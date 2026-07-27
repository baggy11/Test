import "server-only";

import { db } from "@/lib/db";
import { normaliseName } from "@/lib/units/merge";

/**
 * Maps free-text ingredient names onto the canonical ingredient table.
 *
 * This is the bridge that lets AI and imported recipes get real macros: an LLM
 * writes "skinless chicken breast fillets", and we have to recognise that as
 * `chicken-breast` or the recipe has no nutrition at all.
 *
 * Strategy, in order of confidence:
 *   1. exact slug or name
 *   2. known alias
 *   3. normalised-name equality (handles plurals and punctuation)
 *   4. containment either way, longest match wins
 *   5. token overlap, requiring a strong majority
 *
 * Anything below that threshold is reported as unmatched rather than guessed.
 * A wrong match silently corrupts the macros of every recipe that uses it,
 * which is far worse than telling the user we couldn't place an ingredient.
 */

export interface MatchedIngredient {
  slug: string;
  name: string;
  confidence: "exact" | "alias" | "fuzzy";
}

/** Words that carry no identifying information for a food. */
const NOISE = new Set([
  "fresh", "freshly", "dried", "ground", "chopped", "diced", "sliced", "minced",
  "grated", "crushed", "whole", "large", "small", "medium", "extra", "free",
  "range", "organic", "raw", "cooked", "skinless", "boneless", "lean", "light",
  "low", "fat", "reduced", "unsalted", "salted", "of", "the", "a", "an", "and",
  "or", "into", "for", "with", "plus", "to", "taste", "optional", "roughly",
  "finely", "thinly", "good", "quality", "ripe", "peeled", "trimmed",
]);

function tokens(value: string): string[] {
  return normaliseName(value)
    .split(" ")
    .filter((token) => token.length > 1 && !NOISE.has(token));
}

export async function matchIngredients(
  names: string[],
): Promise<Map<string, MatchedIngredient>> {
  const results = new Map<string, MatchedIngredient>();
  if (names.length === 0) return results;

  // One query for the whole batch. Per-name queries would make a 20-ingredient
  // import 20 round-trips.
  const all = await db.ingredient.findMany({
    select: { slug: true, name: true, aliases: true },
  });

  const bySlug = new Map(all.map((i) => [i.slug, i]));
  const byExactName = new Map(all.map((i) => [i.name.toLowerCase(), i]));
  const byNormalised = new Map(all.map((i) => [normaliseName(i.name), i]));
  const byAlias = new Map<string, (typeof all)[number]>();
  for (const ingredient of all) {
    for (const alias of ingredient.aliases) {
      byAlias.set(normaliseName(alias), ingredient);
    }
  }

  const indexed = all.map((ingredient) => ({
    ingredient,
    normalised: normaliseName(ingredient.name),
    tokens: tokens(ingredient.name),
  }));

  for (const rawName of names) {
    const lower = rawName.trim().toLowerCase();
    const normalised = normaliseName(rawName);
    if (!normalised) continue;

    // 1 & 2 — exact and alias
    const exact = bySlug.get(lower) ?? byExactName.get(lower) ?? byNormalised.get(normalised);
    if (exact) {
      results.set(rawName, { slug: exact.slug, name: exact.name, confidence: "exact" });
      continue;
    }

    const alias = byAlias.get(normalised);
    if (alias) {
      results.set(rawName, { slug: alias.slug, name: alias.name, confidence: "alias" });
      continue;
    }

    // 3 & 4 — containment, longest canonical name wins so "chicken breast"
    // beats "chicken" for "grilled chicken breast".
    const contained = indexed
      .filter(
        (entry) =>
          normalised.includes(entry.normalised) || entry.normalised.includes(normalised),
      )
      .sort((a, b) => b.normalised.length - a.normalised.length)[0];

    if (contained) {
      results.set(rawName, {
        slug: contained.ingredient.slug,
        name: contained.ingredient.name,
        confidence: "fuzzy",
      });
      continue;
    }

    // 5 — token overlap. Requires most of the canonical name's meaningful
    // tokens to be present, so "chicken stock" doesn't match "chicken breast".
    const queryTokens = new Set(tokens(rawName));
    if (queryTokens.size === 0) continue;

    let best: { slug: string; name: string; score: number } | null = null;

    for (const entry of indexed) {
      if (entry.tokens.length === 0) continue;
      const overlap = entry.tokens.filter((token) => queryTokens.has(token)).length;
      if (overlap === 0) continue;

      const coverage = overlap / entry.tokens.length;
      const precision = overlap / queryTokens.size;
      const score = coverage * 0.65 + precision * 0.35;

      if (!best || score > best.score) {
        best = { slug: entry.ingredient.slug, name: entry.ingredient.name, score };
      }
    }

    if (best && best.score >= 0.6) {
      results.set(rawName, { slug: best.slug, name: best.name, confidence: "fuzzy" });
    }
  }

  return results;
}

/**
 * Checks output against the user's hard exclusions.
 *
 * Runs *after* the model has replied, because a prompt instruction is a request
 * and this is a guarantee. Returns the offending ingredient names so the caller
 * can reject and explain rather than silently saving something the user
 * explicitly said they will not eat.
 */
export async function findExcludedIngredients(
  ingredientNames: string[],
  avoid: string[],
  allowExceptions: string[],
): Promise<string[]> {
  if (avoid.length === 0) return [];

  const exceptions = allowExceptions.map((e) => e.toLowerCase());
  const offenders: string[] = [];

  // The "fish" exclusion is class-based rather than a string match — the food
  // database knows which ingredients are fish, so a recipe calling for
  // anchovies or fish sauce is caught even though neither contains "fish"
  // as a whole word in a way a naive check would reliably find.
  const excludesFish = avoid.some((term) => term.toLowerCase() === "fish");

  if (excludesFish) {
    const matched = await matchIngredients(ingredientNames);
    const slugs = [...matched.values()].map((m) => m.slug);

    if (slugs.length > 0) {
      const fishIngredients = await db.ingredient.findMany({
        where: { slug: { in: slugs }, isFish: true },
        select: { slug: true, name: true },
      });

      for (const fish of fishIngredients) {
        const isException = exceptions.some((exception) => fish.slug.includes(exception));
        if (!isException) offenders.push(fish.name);
      }
    }
  }

  // Plain term matching for everything else the user has excluded.
  for (const term of avoid) {
    const lower = term.toLowerCase();
    if (lower === "fish") continue;

    for (const name of ingredientNames) {
      const normalised = name.toLowerCase();
      if (!normalised.includes(lower)) continue;
      if (exceptions.some((exception) => normalised.includes(exception))) continue;
      offenders.push(name);
    }
  }

  return [...new Set(offenders)];
}
