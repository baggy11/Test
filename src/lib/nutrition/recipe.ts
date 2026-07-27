/**
 * Recipe nutrition.
 *
 * Computed from the canonical ingredient table rather than stored by hand, so a
 * recipe's macros can never drift from its ingredient list. The result is
 * denormalised onto the recipe row on write (see PLAN.md §3.5) — this function
 * is the single place that number is produced, for the seed and for every
 * create/update path.
 */

import { toGrams, type ConvertibleIngredient, type Unit } from "@/lib/units";
import type { MacroSet } from "./macros";

export interface NutritionIngredientInput {
  quantity: number;
  unit: Unit;
  ingredient: ConvertibleIngredient & {
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
    fiberPer100g: number;
    isFish?: boolean;
  };
}

export interface RecipeNutritionResult extends MacroSet {
  /** Ingredients whose quantity could not be resolved to grams. */
  unresolved: number;
  containsFish: boolean;
}

/**
 * Totals a recipe and divides by servings.
 *
 * Ingredients that cannot be converted to grams are *counted and reported*
 * rather than silently skipped. A recipe whose macros quietly omit an
 * ingredient is worse than one that admits it is incomplete, and the UI shows a
 * caveat when `unresolved > 0`.
 */
export function computeRecipeNutrition(
  ingredients: NutritionIngredientInput[],
  servings: number,
): RecipeNutritionResult {
  let kcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let unresolved = 0;
  let containsFish = false;

  for (const entry of ingredients) {
    if (entry.ingredient.isFish) containsFish = true;

    const grams = toGrams(entry.quantity, entry.unit, entry.ingredient);
    if (grams === null) {
      unresolved += 1;
      continue;
    }

    const factor = grams / 100;
    kcal += entry.ingredient.kcalPer100g * factor;
    proteinG += entry.ingredient.proteinPer100g * factor;
    carbsG += entry.ingredient.carbsPer100g * factor;
    fatG += entry.ingredient.fatPer100g * factor;
    fiberG += entry.ingredient.fiberPer100g * factor;
  }

  const perServing = Math.max(1, servings);

  return {
    kcal: round1(kcal / perServing),
    proteinG: round1(proteinG / perServing),
    carbsG: round1(carbsG / perServing),
    fatG: round1(fatG / perServing),
    fiberG: round1(fiberG / perServing),
    unresolved,
    containsFish,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Scales a recipe's ingredient quantities for a different number of servings.
 *
 * Seasonings scale sub-linearly on purpose: doubling a recipe does not mean
 * doubling the salt, chilli or dried herbs, and a scaler that says otherwise
 * ruins the dish. This is the rule real cooks apply without thinking about it.
 */
const SUBLINEAR_CATEGORIES = new Set(["SPICES"]);

export function scaleQuantity(
  quantity: number,
  factor: number,
  category?: string,
): number {
  if (factor === 1) return quantity;

  const scaled =
    category && SUBLINEAR_CATEGORIES.has(category)
      ? quantity * Math.pow(factor, 0.7)
      : quantity * factor;

  // Keep two significant-ish decimals without producing 0.30000000000000004.
  return Math.round(scaled * 100) / 100;
}
