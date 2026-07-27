import "server-only";

import { db } from "@/lib/db";
import { aiRecipeSchema, type AiRecipe, type GenerateRequest, type ImproveGoal } from "./schemas";
import { completeStructured, getAiConfig, AiError } from "./provider";
import {
  RECIPE_SYSTEM_PROMPT,
  IMPORT_SYSTEM_PROMPT,
  buildGeneratePrompt,
  buildImportPrompt,
  buildImprovePrompt,
} from "./prompts";
import {
  detectPlatform,
  findJsonLdRecipe,
  jsonLdToRecipe,
  parseFreeText,
} from "./extract";
import { findExcludedIngredients, matchIngredients } from "./match";

export interface AiResult<T> {
  data: T | null;
  provider: "llm" | "heuristic";
  /** Non-fatal notes worth showing the user. */
  warnings: string[];
  error?: string;
}

/**
 * Turns a loose AI/extracted recipe into something `saveRecipe` accepts.
 *
 * Ingredients that can't be matched to the canonical food database are dropped
 * from the saved recipe and reported, because keeping them would mean a recipe
 * whose macros silently exclude an ingredient. Better to say "I couldn't place
 * harissa paste" than to store a protein number that is quietly wrong.
 */
export async function resolveRecipe(recipe: AiRecipe) {
  const names = recipe.ingredients.map((i) => i.name);
  const matched = await matchIngredients(names);

  const resolved: Array<{
    ingredientSlug: string;
    quantity: number;
    unit: AiRecipe["ingredients"][number]["unit"];
    note?: string;
    optional?: boolean;
  }> = [];
  const unmatched: string[] = [];

  for (const ingredient of recipe.ingredients) {
    const match = matched.get(ingredient.name);
    if (!match) {
      unmatched.push(ingredient.name);
      continue;
    }
    resolved.push({
      ingredientSlug: match.slug,
      quantity: ingredient.quantity,
      unit: ingredient.unit,
      note: ingredient.note,
      optional: ingredient.optional,
    });
  }

  return { resolved, unmatched, matched };
}

// ---------------------------------------------------------------------------
// Generate
// ---------------------------------------------------------------------------

export async function generateRecipe(request: GenerateRequest): Promise<AiResult<AiRecipe>> {
  const warnings: string[] = [];
  const config = getAiConfig();

  if (config) {
    try {
      const recipe = await completeStructured(
        config,
        aiRecipeSchema,
        RECIPE_SYSTEM_PROMPT,
        buildGeneratePrompt(request),
      );

      // Verify the exclusion independently. A prompt is a request; this is the
      // guarantee.
      const offenders = await findExcludedIngredients(
        recipe.ingredients.map((i) => i.name),
        request.avoid,
        request.allowExceptions,
      );

      if (offenders.length > 0) {
        return {
          data: null,
          provider: "llm",
          warnings,
          error: `The generated recipe included ${offenders.join(", ")}, which you've excluded. Try again — it usually gets it right on a second pass.`,
        };
      }

      return { data: recipe, provider: "llm", warnings };
    } catch (error) {
      warnings.push(
        error instanceof AiError
          ? `AI provider unavailable (${error.message}). Composed one from your recipe library instead.`
          : "AI provider unavailable. Composed one from your recipe library instead.",
      );
    }
  } else {
    warnings.push(
      "No AI key is configured, so this was composed from your existing recipe library rather than written fresh.",
    );
  }

  const fallback = await composeFromLibrary(request);
  return { data: fallback, provider: "heuristic", warnings };
}

/**
 * The no-API-key path for generation.
 *
 * Rather than fabricating a recipe, it finds the best real recipe in the
 * library for the stated constraints. That is genuinely useful — it is a
 * constrained search, which is what most "generate me something with chicken
 * and rice" requests actually want — and it never invents nutrition data.
 */
async function composeFromLibrary(request: GenerateRequest): Promise<AiRecipe | null> {
  const candidates = await db.recipe.findMany({
    where: {
      isPublic: true,
      ...(request.targetKcal ? { kcal: { lte: request.targetKcal * 1.18 } } : {}),
      ...(request.targetProteinG ? { proteinG: { gte: request.targetProteinG * 0.85 } } : {}),
      ...(request.cuisine ? { cuisine: { equals: request.cuisine, mode: "insensitive" } } : {}),
      ...(request.mealType ? { mealTypes: { has: request.mealType.toLowerCase() } } : {}),
      ...(request.equipment.length > 0 ? { equipment: { hasSome: request.equipment } } : {}),
      ...(request.avoid.some((a) => a.toLowerCase() === "fish") &&
      request.allowExceptions.length === 0
        ? { containsFish: false }
        : {}),
    },
    include: {
      ingredients: { include: { ingredient: true }, orderBy: { sortOrder: "asc" } },
      steps: { orderBy: { index: "asc" } },
    },
    take: 40,
  });

  if (candidates.length === 0) return null;

  // Rank by how many of the user's on-hand ingredients each recipe uses.
  const have = new Set(request.haveIngredients.map((i) => i.toLowerCase().trim()));

  const scored = candidates
    .map((recipe) => {
      const total = recipe.ingredients.length || 1;
      const used = recipe.ingredients.filter((line) =>
        [...have].some(
          (item) =>
            line.ingredient.name.toLowerCase().includes(item) ||
            item.includes(line.ingredient.name.toLowerCase()),
        ),
      ).length;

      let score = used * 3 + (used / total) * 4;
      if (request.maxMinutes && recipe.prepMinutes + recipe.cookMinutes <= request.maxMinutes) {
        score += 2;
      }
      return { recipe, score, used };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0]!.recipe;

  return aiRecipeSchema.parse({
    title: best.title,
    subtitle: best.subtitle ?? undefined,
    description: best.description ?? undefined,
    servings: best.servings,
    prepMinutes: best.prepMinutes,
    cookMinutes: best.cookMinutes,
    difficulty: best.difficulty,
    cuisine: best.cuisine,
    mealTypes: best.mealTypes,
    tags: best.tags,
    equipment: best.equipment,
    ingredients: best.ingredients.map((line) => ({
      name: line.ingredient.name,
      quantity: line.quantity,
      unit: line.unit,
      note: line.note ?? undefined,
      optional: line.optional,
    })),
    steps: best.steps.map((step) => ({
      text: step.text,
      timerSeconds: step.timerSeconds ?? undefined,
    })),
  });
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface ImportInput {
  url?: string;
  text?: string;
}

export async function importRecipe(input: ImportInput): Promise<
  AiResult<AiRecipe> & { platform: ReturnType<typeof detectPlatform> | "PASTED"; sourceUrl?: string }
> {
  const warnings: string[] = [];
  const platform = input.url ? detectPlatform(input.url) : "PASTED";

  let text = input.text ?? "";
  let structured: Partial<AiRecipe> | null = null;

  if (input.url) {
    const fetched = await fetchPage(input.url);

    if (fetched.error) {
      warnings.push(fetched.error);
    } else if (fetched.html) {
      // JSON-LD first. It is exact, free, and needs no model.
      const node = findJsonLdRecipe(fetched.html);
      if (node) {
        structured = jsonLdToRecipe(node);
        if (structured?.ingredients?.length && structured.steps?.length) {
          const complete = aiRecipeSchema.safeParse({
            cuisine: "Other",
            servings: 2,
            prepMinutes: 10,
            cookMinutes: 20,
            difficulty: "EASY",
            mealTypes: [],
            tags: [],
            equipment: [],
            ...structured,
          });

          if (complete.success) {
            return {
              data: complete.data,
              provider: "heuristic",
              warnings,
              platform,
              sourceUrl: input.url,
            };
          }
        }
      }

      text = htmlToText(fetched.html).slice(0, 16000);
    }
  }

  if (!text.trim()) {
    return {
      data: null,
      provider: "heuristic",
      warnings,
      platform,
      sourceUrl: input.url,
      error:
        platform === "WEBSITE"
          ? "Couldn't read a recipe from that page. Try copying the recipe text and pasting it instead."
          : `${friendlyPlatform(platform)} doesn't allow reading posts programmatically. Copy the caption and paste it in — that works reliably.`,
    };
  }

  const config = getAiConfig();

  if (config) {
    try {
      const recipe = await completeStructured(
        config,
        aiRecipeSchema,
        IMPORT_SYSTEM_PROMPT,
        buildImportPrompt(friendlyPlatform(platform), text),
      );
      return { data: recipe, provider: "llm", warnings, platform, sourceUrl: input.url };
    } catch (error) {
      warnings.push(
        error instanceof AiError
          ? `AI extraction failed (${error.message}). Fell back to pattern matching.`
          : "AI extraction failed. Fell back to pattern matching.",
      );
    }
  } else {
    warnings.push("No AI key configured — extracted with pattern matching, so check the result.");
  }

  const heuristic = parseFreeText(text);
  const merged = aiRecipeSchema.safeParse({
    title: structured?.title ?? heuristic.title ?? "Imported recipe",
    servings: structured?.servings ?? 2,
    prepMinutes: structured?.prepMinutes ?? 10,
    cookMinutes: structured?.cookMinutes ?? 20,
    difficulty: "EASY",
    cuisine: structured?.cuisine ?? "Other",
    mealTypes: [],
    tags: [],
    equipment: [],
    ingredients: structured?.ingredients ?? heuristic.ingredients,
    steps: structured?.steps ?? heuristic.steps,
  });

  if (!merged.success) {
    return {
      data: null,
      provider: "heuristic",
      warnings,
      platform,
      sourceUrl: input.url,
      error:
        "Couldn't find an ingredient list and method in that. Paste the recipe text with an “Ingredients” and a “Method” heading and it'll work.",
    };
  }

  return { data: merged.data, provider: "heuristic", warnings, platform, sourceUrl: input.url };
}

async function fetchPage(url: string): Promise<{ html?: string; error?: string }> {
  const platform = detectPlatform(url);

  // We do not pretend to be a browser to get around a login wall. These
  // platforms require authentication and their terms restrict scraping, so the
  // honest answer is to route the user to the paste flow that actually works.
  if (platform === "INSTAGRAM" || platform === "TIKTOK" || platform === "FACEBOOK") {
    return {
      error: `${friendlyPlatform(platform)} requires a login to read posts, so the link can't be fetched directly.`,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);

    const response = await fetch(url, {
      headers: {
        // Identify honestly, and ask for HTML.
        "User-Agent": "MiseRecipeImporter/1.0 (+https://mise.app/bot)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
      redirect: "follow",
    });

    clearTimeout(timer);

    if (!response.ok) {
      return { error: `That page returned ${response.status}.` };
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("html")) {
      return { error: "That link isn't a web page." };
    }

    // Cap the read so a pathological page can't exhaust memory.
    const html = (await response.text()).slice(0, 900_000);
    return { html };
  } catch (error) {
    return {
      error:
        error instanceof Error && error.name === "AbortError"
          ? "That page took too long to load."
          : "Couldn't reach that page.",
    };
  }
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function friendlyPlatform(platform: string): string {
  const names: Record<string, string> = {
    INSTAGRAM: "Instagram",
    TIKTOK: "TikTok",
    YOUTUBE: "YouTube",
    FACEBOOK: "Facebook",
    PINTEREST: "Pinterest",
    WEBSITE: "web page",
    PASTED: "pasted text",
  };
  return names[platform] ?? "page";
}

// ---------------------------------------------------------------------------
// Improve
// ---------------------------------------------------------------------------

export async function improveRecipe(
  recipeId: string,
  goal: ImproveGoal,
  preferences: { avoid: string[]; allowExceptions: string[] },
): Promise<AiResult<AiRecipe>> {
  const recipe = await db.recipe.findUnique({
    where: { id: recipeId },
    include: {
      ingredients: { include: { ingredient: true }, orderBy: { sortOrder: "asc" } },
      steps: { orderBy: { index: "asc" } },
    },
  });

  if (!recipe) return { data: null, provider: "heuristic", warnings: [], error: "Recipe not found." };

  const config = getAiConfig();

  if (!config) {
    return {
      data: null,
      provider: "heuristic",
      warnings: [],
      error:
        "Rewriting a recipe needs an AI key — it's the one feature that can't be done with pattern matching. Add AI_API_KEY to your environment and this will work.",
    };
  }

  try {
    const improved = await completeStructured(
      config,
      aiRecipeSchema,
      RECIPE_SYSTEM_PROMPT,
      buildImprovePrompt(
        {
          title: recipe.title,
          servings: recipe.servings,
          ingredients: recipe.ingredients.map((line) => ({
            name: line.ingredient.name,
            quantity: line.quantity,
            unit: line.unit,
            note: line.note,
          })),
          steps: recipe.steps.map((step) => step.text),
        },
        goal,
        preferences.avoid,
        preferences.allowExceptions,
      ),
    );

    const offenders = await findExcludedIngredients(
      improved.ingredients.map((i) => i.name),
      preferences.avoid,
      preferences.allowExceptions,
    );

    if (offenders.length > 0) {
      return {
        data: null,
        provider: "llm",
        warnings: [],
        error: `The rewrite added ${offenders.join(", ")}, which you've excluded. Try again.`,
      };
    }

    return { data: improved, provider: "llm", warnings: [] };
  } catch (error) {
    return {
      data: null,
      provider: "llm",
      warnings: [],
      error:
        error instanceof AiError
          ? `The AI provider couldn't complete that: ${error.message}`
          : "Something went wrong talking to the AI provider.",
    };
  }
}
