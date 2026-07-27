import "server-only";

import { db } from "@/lib/db";
import { addDays, toDateKey } from "@/lib/dates";
import { sumMacros, type MacroSet, ZERO_MACROS } from "@/lib/nutrition/macros";

export interface PlanEntryView {
  id: string;
  dateKey: string;
  slot: "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";
  servings: number;
  eaten: boolean;
  sortOrder: number;
  recipe: {
    id: string;
    slug: string;
    title: string;
    imageUrl: string | null;
    accent: string;
    prepMinutes: number;
    cookMinutes: number;
  } | null;
  customTitle: string | null;
  macros: MacroSet;
}

/** Loads a date range of the plan, with macros already scaled by servings. */
export async function getPlanRange(userId: string, from: Date, to: Date) {
  const entries = await db.mealPlanEntry.findMany({
    where: { userId, date: { gte: from, lte: to } },
    orderBy: [{ date: "asc" }, { sortOrder: "asc" }],
    include: {
      recipe: {
        select: {
          id: true, slug: true, title: true, imageUrl: true, accent: true,
          prepMinutes: true, cookMinutes: true,
          kcal: true, proteinG: true, carbsG: true, fatG: true, fiberG: true,
        },
      },
    },
  });

  return entries.map<PlanEntryView>((entry) => {
    const base: MacroSet = entry.recipe
      ? {
          kcal: entry.recipe.kcal,
          proteinG: entry.recipe.proteinG,
          carbsG: entry.recipe.carbsG,
          fatG: entry.recipe.fatG,
          fiberG: entry.recipe.fiberG,
        }
      : {
          kcal: entry.customKcal ?? 0,
          proteinG: entry.customProteinG ?? 0,
          carbsG: entry.customCarbsG ?? 0,
          fatG: entry.customFatG ?? 0,
          fiberG: entry.customFiberG ?? 0,
        };

    return {
      id: entry.id,
      dateKey: toDateKey(entry.date),
      slot: entry.slot,
      servings: entry.servings,
      eaten: entry.eaten,
      sortOrder: entry.sortOrder,
      customTitle: entry.customTitle,
      recipe: entry.recipe
        ? {
            id: entry.recipe.id,
            slug: entry.recipe.slug,
            title: entry.recipe.title,
            imageUrl: entry.recipe.imageUrl,
            accent: entry.recipe.accent,
            prepMinutes: entry.recipe.prepMinutes,
            cookMinutes: entry.recipe.cookMinutes,
          }
        : null,
      macros: {
        kcal: base.kcal * entry.servings,
        proteinG: base.proteinG * entry.servings,
        carbsG: base.carbsG * entry.servings,
        fatG: base.fatG * entry.servings,
        fiberG: base.fiberG * entry.servings,
      },
    };
  });
}

export function totalsByDay(entries: PlanEntryView[]): Map<string, MacroSet> {
  const totals = new Map<string, MacroSet>();
  for (const entry of entries) {
    totals.set(entry.dateKey, sumMacros([totals.get(entry.dateKey) ?? ZERO_MACROS, entry.macros]));
  }
  return totals;
}

export function weekTotals(entries: PlanEntryView[]): MacroSet {
  return sumMacros(entries.map((entry) => entry.macros));
}

/** Macros actually eaten on a day — the dashboard's source of truth. */
export async function getDayIntake(userId: string, date: Date): Promise<MacroSet> {
  const entries = await getPlanRange(userId, date, date);
  return sumMacros(entries.filter((e) => e.eaten).map((e) => e.macros));
}

/** The target in force on a given date. Dated rows, so history stays honest. */
export async function getTargetForDate(userId: string, date: Date) {
  return db.nutritionTarget.findFirst({
    where: { userId, effectiveFrom: { lte: date } },
    orderBy: { effectiveFrom: "desc" },
  });
}

export async function getUpcomingWeekRecipeIds(userId: string, from: Date, days = 7) {
  const entries = await db.mealPlanEntry.findMany({
    where: { userId, date: { gte: from, lte: addDays(from, days - 1) }, recipeId: { not: null } },
    select: { recipeId: true, servings: true, recipe: { select: { title: true, servings: true } } },
  });
  return entries;
}
