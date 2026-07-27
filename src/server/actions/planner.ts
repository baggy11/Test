"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { fromDateKey } from "@/lib/dates";

const slotSchema = z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]);
const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function addToPlan(input: {
  recipeId: string;
  dateKey: string;
  slot: string;
  servings?: number;
}) {
  const user = await requireUser();

  const parsed = z
    .object({
      recipeId: z.string().min(1),
      dateKey: dateKeySchema,
      slot: slotSchema,
      servings: z.number().min(0.25).max(12).default(1),
    })
    .safeParse(input);

  if (!parsed.success) return { error: "That doesn't look like a valid plan entry." };

  const { recipeId, dateKey, slot, servings } = parsed.data;
  const date = fromDateKey(dateKey);

  const last = await db.mealPlanEntry.findFirst({
    where: { userId: user.id, date, slot },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  await db.mealPlanEntry.create({
    data: {
      userId: user.id,
      recipeId,
      date,
      slot,
      servings,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}

/**
 * Moves an entry to a new day and slot.
 *
 * `deleteMany`-style scoping on `userId` is deliberate throughout this module:
 * an entry id from a drag event is client-supplied, so every mutation must
 * prove ownership in the same query rather than trusting it.
 */
export async function movePlanEntry(entryId: string, dateKey: string, slot: string) {
  const user = await requireUser();

  const parsed = z
    .object({ entryId: z.string().min(1), dateKey: dateKeySchema, slot: slotSchema })
    .safeParse({ entryId, dateKey, slot });

  if (!parsed.success) return { error: "Invalid move." };

  const result = await db.mealPlanEntry.updateMany({
    where: { id: parsed.data.entryId, userId: user.id },
    data: { date: fromDateKey(parsed.data.dateKey), slot: parsed.data.slot },
  });

  if (result.count === 0) return { error: "That meal is no longer in your plan." };

  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}

export async function removePlanEntry(entryId: string) {
  const user = await requireUser();
  await db.mealPlanEntry.deleteMany({ where: { id: entryId, userId: user.id } });
  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}

export async function setPlanEntryServings(entryId: string, servings: number) {
  const user = await requireUser();
  const clamped = Math.min(12, Math.max(0.25, servings));
  await db.mealPlanEntry.updateMany({
    where: { id: entryId, userId: user.id },
    data: { servings: clamped },
  });
  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}

/** Marks a planned meal as eaten — this is the entire food-logging flow. */
export async function toggleEaten(entryId: string) {
  const user = await requireUser();

  const entry = await db.mealPlanEntry.findFirst({
    where: { id: entryId, userId: user.id },
    select: { id: true, eaten: true },
  });
  if (!entry) return { error: "Not found." };

  await db.mealPlanEntry.update({
    where: { id: entry.id },
    data: { eaten: !entry.eaten, eatenAt: entry.eaten ? null : new Date() },
  });

  revalidatePath("/planner");
  revalidatePath("/today");
  return { eaten: !entry.eaten };
}

export async function addCustomMeal(input: {
  dateKey: string;
  slot: string;
  title: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}) {
  const user = await requireUser();

  const parsed = z
    .object({
      dateKey: dateKeySchema,
      slot: slotSchema,
      title: z.string().trim().min(1).max(120),
      kcal: z.number().min(0).max(10000),
      proteinG: z.number().min(0).max(500),
      carbsG: z.number().min(0).max(1000),
      fatG: z.number().min(0).max(500),
    })
    .safeParse(input);

  if (!parsed.success) return { error: "Check those numbers." };

  await db.mealPlanEntry.create({
    data: {
      userId: user.id,
      date: fromDateKey(parsed.data.dateKey),
      slot: parsed.data.slot,
      customTitle: parsed.data.title,
      customKcal: parsed.data.kcal,
      customProteinG: parsed.data.proteinG,
      customCarbsG: parsed.data.carbsG,
      customFatG: parsed.data.fatG,
      customFiberG: 0,
    },
  });

  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}

/** Copies a whole day onto another — the meal-prep shortcut people actually use. */
export async function duplicateDay(fromKey: string, toKey: string) {
  const user = await requireUser();
  const source = await db.mealPlanEntry.findMany({
    where: { userId: user.id, date: fromDateKey(fromKey) },
  });

  if (source.length === 0) return { error: "Nothing to copy from that day." };

  await db.mealPlanEntry.createMany({
    data: source.map((entry) => ({
      userId: user.id,
      date: fromDateKey(toKey),
      slot: entry.slot,
      recipeId: entry.recipeId,
      customTitle: entry.customTitle,
      customKcal: entry.customKcal,
      customProteinG: entry.customProteinG,
      customCarbsG: entry.customCarbsG,
      customFatG: entry.customFatG,
      customFiberG: entry.customFiberG,
      servings: entry.servings,
      sortOrder: entry.sortOrder,
      // Never copy the eaten flag — you have not eaten next Tuesday's dinner.
      eaten: false,
    })),
  });

  revalidatePath("/planner");
  return { ok: true, copied: source.length };
}

export async function clearDay(dateKey: string) {
  const user = await requireUser();
  await db.mealPlanEntry.deleteMany({ where: { userId: user.id, date: fromDateKey(dateKey) } });
  revalidatePath("/planner");
  revalidatePath("/today");
  return { ok: true };
}
