/**
 * Merging recipe ingredients into a shopping list.
 *
 * The rule that shapes this file: **never invent a conversion.** When three
 * recipes call for chicken in grams, pounds and "breasts", they merge into one
 * line. When two recipes call for something in units that genuinely cannot be
 * reconciled, the list shows two lines rather than a confident wrong number.
 * A shopping list that quietly halves a quantity is worse than one that asks the
 * shopper to add two numbers themselves.
 */

import {
  bestDisplayUnit,
  toGrams,
  UNITS,
  type ConvertibleIngredient,
  type Unit,
} from "./index";

export type AisleCategory =
  | "PRODUCE" | "FRUIT" | "MEAT" | "DAIRY" | "BAKERY"
  | "FROZEN" | "PANTRY" | "SPICES" | "DRINKS" | "HOUSEHOLD" | "OTHER";

export interface MergeableItem {
  ingredientId: string | null;
  name: string;
  quantity: number;
  unit: Unit;
  category: AisleCategory;
  optional?: boolean;
  /** Where this came from, for the "why is this on my list?" popover. */
  source?: { recipeId: string; recipeTitle: string; servings: number };
  ingredient?: ConvertibleIngredient | null;
  costPer100g?: number | null;
}

export interface MergedItem {
  ingredientId: string | null;
  name: string;
  quantity: number;
  unit: Unit;
  category: AisleCategory;
  /** Grams, when the line resolved to a mass. Drives cost and pantry offset. */
  grams: number | null;
  sources: Array<{ recipeId: string; recipeTitle: string; servings: number }>;
  estCost: number | null;
  optional: boolean;
}

/**
 * Key for grouping. Falls back to a normalised name when there is no canonical
 * ingredient, so manually typed "Red onion" and "red onions" still merge.
 */
function groupKey(item: MergeableItem): string {
  if (item.ingredientId) return `id:${item.ingredientId}`;
  return `name:${normaliseName(item.name)}`;
}

export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    // Strip a trailing plural so "eggs" and "egg" land together. Deliberately
    // naive — it only has to work on food nouns, and over-clever stemming
    // merges things that shouldn't merge.
    .replace(/\b(\w{4,})s\b/g, "$1")
    .trim();
}

export function mergeItems(items: MergeableItem[]): MergedItem[] {
  const groups = new Map<string, MergeableItem[]>();

  for (const item of items) {
    if (item.quantity <= 0) continue;
    const key = groupKey(item);
    const existing = groups.get(key);
    if (existing) existing.push(item);
    else groups.set(key, [item]);
  }

  const merged: MergedItem[] = [];

  for (const group of groups.values()) {
    const first = group[0]!;

    // Split the group by whether each line can reach grams. Convertible lines
    // sum into one; the rest fall back to summing within their own unit.
    const convertible: Array<{ item: MergeableItem; grams: number }> = [];
    const stubborn = new Map<Unit, MergeableItem[]>();

    for (const item of group) {
      const grams = toGrams(item.quantity, item.unit, item.ingredient);
      if (grams !== null) {
        convertible.push({ item, grams });
      } else {
        const bucket = stubborn.get(item.unit);
        if (bucket) bucket.push(item);
        else stubborn.set(item.unit, [item]);
      }
    }

    if (convertible.length > 0) {
      const totalGrams = convertible.reduce((sum, c) => sum + c.grams, 0);
      const display = bestDisplayUnit(totalGrams, first.ingredient);
      merged.push({
        ingredientId: first.ingredientId,
        name: first.name,
        quantity: display.quantity,
        unit: display.unit,
        category: first.category,
        grams: totalGrams,
        sources: collectSources(convertible.map((c) => c.item)),
        estCost: estimateCost(totalGrams, first.costPer100g),
        // A line is only optional if every contributing recipe treated it so.
        optional: convertible.every((c) => c.item.optional === true),
      });
    }

    for (const [unit, bucket] of stubborn) {
      const quantity = bucket.reduce((sum, i) => sum + i.quantity, 0);
      merged.push({
        ingredientId: first.ingredientId,
        name: first.name,
        quantity: roundCount(quantity, unit),
        unit,
        category: first.category,
        grams: null,
        sources: collectSources(bucket),
        estCost: null,
        optional: bucket.every((i) => i.optional === true),
      });
    }
  }

  return merged;
}

function collectSources(items: MergeableItem[]) {
  const out = new Map<string, { recipeId: string; recipeTitle: string; servings: number }>();
  for (const item of items) {
    if (!item.source) continue;
    const existing = out.get(item.source.recipeId);
    if (existing) existing.servings += item.source.servings;
    else out.set(item.source.recipeId, { ...item.source });
  }
  return [...out.values()];
}

/** Count units round up — you cannot buy 2.3 lemons. */
function roundCount(quantity: number, unit: Unit): number {
  if (UNITS[unit].kind === "count") return Math.ceil(quantity);
  return Math.round(quantity * 100) / 100;
}

function estimateCost(grams: number, costPer100g?: number | null): number | null {
  if (costPer100g == null || !Number.isFinite(costPer100g)) return null;
  return Math.round((grams / 100) * costPer100g * 100) / 100;
}

/**
 * Subtracts what the user already owns.
 *
 * Deliberately conservative: only offsets when both sides resolve to grams, and
 * never removes a line entirely unless the pantry covers it with 5% to spare.
 * The failure mode we are avoiding is a shopper arriving home without something
 * they thought they had.
 */
export function applyPantry(
  items: MergedItem[],
  pantry: Array<{
    ingredientId: string | null;
    name: string;
    quantity: number;
    unit: Unit;
    ingredient?: ConvertibleIngredient | null;
  }>,
): Array<MergedItem & { pantryOffsetGrams: number; coveredByPantry: boolean }> {
  const owned = new Map<string, number>();

  for (const entry of pantry) {
    const grams = toGrams(entry.quantity, entry.unit, entry.ingredient);
    if (grams === null) continue;
    const key = entry.ingredientId ? `id:${entry.ingredientId}` : `name:${normaliseName(entry.name)}`;
    owned.set(key, (owned.get(key) ?? 0) + grams);
  }

  return items.map((item) => {
    const key = item.ingredientId ? `id:${item.ingredientId}` : `name:${normaliseName(item.name)}`;
    const have = owned.get(key) ?? 0;

    if (item.grams === null || have <= 0) {
      return { ...item, pantryOffsetGrams: 0, coveredByPantry: false };
    }

    const covered = have >= item.grams * 1.05;
    const remaining = Math.max(0, item.grams - have);
    const display = bestDisplayUnit(remaining, null);

    return {
      ...item,
      quantity: covered ? item.quantity : display.quantity,
      unit: covered ? item.unit : display.unit,
      pantryOffsetGrams: Math.min(have, item.grams),
      coveredByPantry: covered,
    };
  });
}

export const AISLE_ORDER: AisleCategory[] = [
  "PRODUCE", "FRUIT", "MEAT", "DAIRY", "BAKERY",
  "FROZEN", "PANTRY", "SPICES", "DRINKS", "HOUSEHOLD", "OTHER",
];

export const AISLE_LABELS: Record<AisleCategory, string> = {
  PRODUCE: "Vegetables",
  FRUIT: "Fruit",
  MEAT: "Meat & fish",
  DAIRY: "Dairy & eggs",
  BAKERY: "Bakery",
  FROZEN: "Frozen",
  PANTRY: "Pantry",
  SPICES: "Spices",
  DRINKS: "Drinks",
  HOUSEHOLD: "Household",
  OTHER: "Other",
};

/** Groups into aisles in the order you actually walk a supermarket. */
export function groupByAisle<T extends { category: AisleCategory }>(
  items: T[],
): Array<{ category: AisleCategory; label: string; items: T[] }> {
  const buckets = new Map<AisleCategory, T[]>();
  for (const item of items) {
    const bucket = buckets.get(item.category);
    if (bucket) bucket.push(item);
    else buckets.set(item.category, [item]);
  }

  return AISLE_ORDER.filter((c) => buckets.has(c)).map((category) => ({
    category,
    label: AISLE_LABELS[category],
    items: buckets.get(category)!.sort((a, b) =>
      (a as { name?: string }).name?.localeCompare((b as { name?: string }).name ?? "") ?? 0,
    ),
  }));
}
