/**
 * Recipe extraction without an LLM.
 *
 * Most recipe sites publish `schema.org/Recipe` as JSON-LD — it is a solved
 * problem, and parsing it is both free and more reliable than asking a model to
 * read HTML. This module is the first attempt for every import; the LLM is the
 * fallback for prose and captions, not the default.
 *
 * Pure functions over strings, so the whole thing is unit-testable with no
 * network.
 */

import { parseUnit, type Unit } from "@/lib/units";
import type { AiIngredient, AiRecipe } from "./schemas";

// ---------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------

interface JsonLdRecipe {
  "@type"?: string | string[];
  name?: string;
  description?: string;
  recipeYield?: string | number | Array<string | number>;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  recipeCuisine?: string | string[];
  recipeCategory?: string | string[];
  keywords?: string | string[];
  recipeIngredient?: string[];
  recipeInstructions?: unknown;
  image?: unknown;
}

/** Pulls every JSON-LD block out of a page and finds the Recipe node. */
export function findJsonLdRecipe(html: string): JsonLdRecipe | null {
  const blocks = [...html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )];

  for (const block of blocks) {
    const raw = block[1];
    if (!raw) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      // Sites ship malformed JSON-LD surprisingly often. Skip and try the next.
      continue;
    }

    const found = searchForRecipe(parsed);
    if (found) return found;
  }

  return null;
}

function searchForRecipe(node: unknown, depth = 0): JsonLdRecipe | null {
  if (depth > 6 || node === null || typeof node !== "object") return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = searchForRecipe(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const record = node as Record<string, unknown>;
  const type = record["@type"];
  const types = Array.isArray(type) ? type : type ? [type] : [];
  if (types.some((t) => String(t).toLowerCase() === "recipe")) {
    return record as JsonLdRecipe;
  }

  // @graph is where most WordPress SEO plugins hide the recipe.
  for (const key of ["@graph", "mainEntity", "itemListElement"]) {
    const child = record[key];
    if (child) {
      const found = searchForRecipe(child, depth + 1);
      if (found) return found;
    }
  }

  return null;
}

/** ISO-8601 duration (`PT1H15M`) → minutes. */
export function parseIsoDuration(value?: string): number | undefined {
  if (!value) return undefined;
  const match = /^P(?:([\d.]+)D)?T?(?:([\d.]+)H)?(?:([\d.]+)M)?/.exec(value.trim());
  if (!match) return undefined;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const total = days * 1440 + hours * 60 + minutes;
  return total > 0 ? Math.round(total) : undefined;
}

function firstString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item);
      if (found) return found;
    }
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return firstString(record.url ?? record.text ?? record.name);
  }
  return undefined;
}

function flattenInstructions(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    // Some sites cram the whole method into one string.
    const parts = value
      .split(/\r?\n|(?<=\.)\s{2,}/)
      .map((s) => stripTags(s).trim())
      .filter((s) => s.length > 3);
    out.push(...parts);
    return out;
  }

  if (Array.isArray(value)) {
    for (const item of value) flattenInstructions(item, out);
    return out;
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.itemListElement) return flattenInstructions(record.itemListElement, out);
    const text = record.text ?? record.name;
    if (typeof text === "string") {
      const cleaned = stripTags(text).trim();
      if (cleaned.length > 3) out.push(cleaned);
    }
  }

  return out;
}

function stripTags(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** Converts a JSON-LD Recipe node into our shape. */
export function jsonLdToRecipe(node: JsonLdRecipe): Partial<AiRecipe> | null {
  const title = firstString(node.name);
  if (!title) return null;

  const ingredients = (node.recipeIngredient ?? [])
    .map((line) => parseIngredientLine(stripTags(String(line))))
    .filter((line): line is AiIngredient => line !== null);

  const steps = flattenInstructions(node.recipeInstructions).map((text) => ({ text }));

  const prep = parseIsoDuration(node.prepTime);
  const cook = parseIsoDuration(node.cookTime);
  const total = parseIsoDuration(node.totalTime);

  return {
    title: stripTags(title),
    description: node.description ? stripTags(String(node.description)) : undefined,
    servings: parseYield(node.recipeYield),
    prepMinutes: prep ?? (total && cook ? Math.max(0, total - cook) : (total ? Math.round(total * 0.3) : 10)),
    cookMinutes: cook ?? (total && prep ? Math.max(0, total - prep) : (total ? Math.round(total * 0.7) : 20)),
    cuisine: firstString(node.recipeCuisine) ?? "Other",
    mealTypes: toLowerArray(node.recipeCategory),
    tags: toLowerArray(node.keywords),
    ingredients: ingredients.length > 0 ? ingredients : undefined,
    steps: steps.length > 0 ? steps : undefined,
  };
}

function toLowerArray(value: unknown): string[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : String(value).split(",");
  return raw
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => item.length > 0 && item.length < 30)
    .slice(0, 12);
}

function parseYield(value: unknown): number {
  const text = firstString(value) ?? String(value ?? "");
  const match = /(\d+)/.exec(text);
  const parsed = match ? Number(match[1]) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 24 ? parsed : 2;
}

// ---------------------------------------------------------------------------
// Ingredient line parsing
// ---------------------------------------------------------------------------

const VULGAR_FRACTIONS: Record<string, number> = {
  "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75,
  "⅕": 0.2, "⅖": 0.4, "⅗": 0.6, "⅘": 0.8, "⅙": 1 / 6, "⅛": 0.125, "⅜": 0.375,
};

/**
 * Reads a leading quantity off an ingredient line.
 *
 * The alternatives are tried longest-first, and that ordering is the whole
 * point: a greedy "match a number" rule consumes the `1` of `1/4` and leaves
 * `/4 cup rice` behind, which is exactly the bug this ordering prevents.
 */
function parseLeadingQuantity(text: string): { quantity: number; rest: string } {
  // 1. Mixed number — "2 1/2 tbsp"
  const mixed = /^\s*(\d+)\s+(\d+)\s*\/\s*(\d+)\s*/.exec(text);
  if (mixed) {
    return {
      quantity: Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]),
      rest: text.slice(mixed[0].length),
    };
  }

  // 2. Bare fraction — "1/4 cup"
  const fraction = /^\s*(\d+)\s*\/\s*(\d+)\s*/.exec(text);
  if (fraction) {
    return {
      quantity: Number(fraction[1]) / Number(fraction[2]),
      rest: text.slice(fraction[0].length),
    };
  }

  // 3. Range — "2-3 cloves". The midpoint is less wrong than arbitrarily
  //    picking an end, and rounds sensibly once merged into a shopping list.
  const range = /^\s*(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*/.exec(text);
  if (range) {
    return {
      quantity: (Number(range[1]) + Number(range[2])) / 2,
      rest: text.slice(range[0].length),
    };
  }

  // 4. Plain number — "300 g", "1.5 kg"
  const plain = /^\s*(\d+(?:\.\d+)?)\s*/.exec(text);
  if (plain) {
    return { quantity: Number(plain[1]), rest: text.slice(plain[0].length) };
  }

  // No quantity at all — "salt and pepper to taste".
  return { quantity: 1, rest: text };
}

/**
 * Turns "2 1/2 tbsp olive oil, plus extra for drizzling" into structured data.
 *
 * Handles the notations that actually appear in recipes: vulgar fractions,
 * "1 1/2", ranges like "2-3", and trailing preparation notes after a comma.
 */
export function parseIngredientLine(line: string): AiIngredient | null {
  let text = line.trim();
  if (!text) return null;

  // Drop a leading bullet or list marker.
  text = text.replace(/^[-•*•]\s*/, "");

  for (const [glyph, value] of Object.entries(VULGAR_FRACTIONS)) {
    text = text.replace(glyph, ` ${value} `);
  }

  const { quantity, rest: afterQuantity } = parseLeadingQuantity(text);
  let rest = afterQuantity.trim();

  // Unit is the next token, if it is one we recognise.
  let unit: Unit = "PIECE";
  const unitMatch = /^([a-zA-Z]+)\.?\s+/.exec(rest);
  if (unitMatch?.[1]) {
    const parsed = parseUnit(unitMatch[1]);
    if (parsed) {
      unit = parsed;
      rest = rest.slice(unitMatch[0].length).trim();
    }
  }

  // Split a trailing preparation note.
  let note: string | undefined;
  const commaIndex = rest.indexOf(",");
  if (commaIndex > 0) {
    note = rest.slice(commaIndex + 1).trim() || undefined;
    rest = rest.slice(0, commaIndex).trim();
  }

  rest = rest.replace(/^of\s+/i, "").trim();
  if (!rest) return null;

  const optional = /\boptional\b/i.test(line) || /\bto serve\b/i.test(line);

  return {
    name: rest.slice(0, 80),
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    unit,
    note: note?.slice(0, 120),
    optional: optional || undefined,
  };
}

// ---------------------------------------------------------------------------
// Free-text / caption parsing
// ---------------------------------------------------------------------------

/**
 * Best-effort extraction from pasted text — an Instagram caption, a TikTok
 * description, a screenshot transcription.
 *
 * Deliberately conservative: it looks for the structure creators actually use
 * (an "ingredients" heading, then a "method"/"instructions" heading) and gives
 * up gracefully rather than guessing. The LLM path does much better on messy
 * captions, which is exactly why this is the fallback and not the goal.
 */
export function parseFreeText(text: string): Partial<AiRecipe> {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const ingredientHeading = /^(ingredients?|you'?ll need|what you need|shopping list)\b/i;
  const methodHeading = /^(method|instructions?|directions?|steps?|how to|preparation)\b/i;

  let mode: "none" | "ingredients" | "steps" = "none";
  const ingredientLines: string[] = [];
  const stepLines: string[] = [];
  let title: string | undefined;

  for (const line of lines) {
    if (ingredientHeading.test(line)) { mode = "ingredients"; continue; }
    if (methodHeading.test(line)) { mode = "steps"; continue; }

    if (mode === "none") {
      // First substantial line before any heading is the best title candidate.
      if (!title && line.length > 3 && line.length < 100) title = line.replace(/[#*_]/g, "").trim();
      continue;
    }

    if (mode === "ingredients") ingredientLines.push(line);
    else stepLines.push(line.replace(/^\d+[.)]\s*/, ""));
  }

  // No headings at all — fall back to shape: short lines that start with a
  // number are probably ingredients, long sentences are probably steps.
  if (ingredientLines.length === 0 && stepLines.length === 0) {
    for (const line of lines.slice(1)) {
      if (/^[\d½⅓⅔¼¾]/.test(line) && line.length < 90) ingredientLines.push(line);
      else if (line.length > 40) stepLines.push(line.replace(/^\d+[.)]\s*/, ""));
    }
    title ??= lines[0];
  }

  const ingredients = ingredientLines
    .map((line) => parseIngredientLine(line))
    .filter((line): line is AiIngredient => line !== null);

  return {
    title: title?.slice(0, 120),
    ingredients: ingredients.length > 0 ? ingredients : undefined,
    steps: stepLines.length > 0 ? stepLines.map((text) => ({ text })) : undefined,
  };
}

/** Identifies the source so the UI can be honest about what it can reach. */
export function detectPlatform(url: string):
  | "WEBSITE" | "INSTAGRAM" | "TIKTOK" | "YOUTUBE" | "FACEBOOK" | "PINTEREST" {
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();

  if (host.includes("instagram.")) return "INSTAGRAM";
  if (host.includes("tiktok.")) return "TIKTOK";
  if (host.includes("youtube.") || host.includes("youtu.be")) return "YOUTUBE";
  if (host.includes("facebook.") || host.includes("fb.watch")) return "FACEBOOK";
  if (host.includes("pinterest.")) return "PINTEREST";
  return "WEBSITE";
}
