"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { fromDateKey, formatRange } from "@/lib/dates";
import { scaleQuantity } from "@/lib/nutrition/recipe";
import { applyPantry, mergeItems, type MergeableItem } from "@/lib/units/merge";
import type { Unit } from "@/lib/units";

/**
 * Builds a shopping list from a date range of the meal plan.
 *
 * The interesting work is all in `lib/units/merge` — this function's job is to
 * gather the right rows, scale each recipe by its planned servings, and hand a
 * flat list to the merger. Keeping the arithmetic out of here is what makes it
 * testable without a database.
 */
export async function generateShoppingList(fromKey: string, toKey: string, options?: {
  usePantry?: boolean;
  includeOptional?: boolean;
}) {
  const user = await requireUser();

  const parsed = z
    .object({
      fromKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      toKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .safeParse({ fromKey, toKey });
  if (!parsed.success) return { error: "Invalid date range." };

  const from = fromDateKey(parsed.data.fromKey);
  const to = fromDateKey(parsed.data.toKey);

  const entries = await db.mealPlanEntry.findMany({
    where: { userId: user.id, date: { gte: from, lte: to }, recipeId: { not: null } },
    include: {
      recipe: {
        select: {
          id: true,
          title: true,
          servings: true,
          ingredients: { include: { ingredient: true } },
        },
      },
    },
  });

  if (entries.length === 0) {
    return { error: "There's nothing planned in that range yet." };
  }

  const raw: MergeableItem[] = [];

  for (const entry of entries) {
    if (!entry.recipe) continue;
    // A planned entry of 2 servings against a 4-serving recipe needs half the
    // ingredients, not double.
    const factor = entry.servings / entry.recipe.servings;

    for (const line of entry.recipe.ingredients) {
      if (line.optional && !options?.includeOptional) continue;

      raw.push({
        ingredientId: line.ingredientId,
        name: line.ingredient.name,
        quantity: scaleQuantity(line.quantity, factor, line.ingredient.category),
        unit: line.unit as Unit,
        category: line.ingredient.category,
        optional: line.optional,
        costPer100g: line.ingredient.costPer100g,
        source: {
          recipeId: entry.recipe.id,
          recipeTitle: entry.recipe.title,
          servings: entry.servings,
        },
        ingredient: {
          gramsPerUnit: line.ingredient.gramsPerUnit as Record<string, number> | null,
          densityGPerMl: line.ingredient.densityGPerMl,
          defaultUnit: line.ingredient.defaultUnit as Unit,
        },
      });
    }
  }

  const merged = mergeItems(raw);

  let final = merged.map((item) => ({ ...item, pantryOffsetGrams: 0, coveredByPantry: false }));

  if (options?.usePantry !== false) {
    const pantry = await db.pantryItem.findMany({
      where: { userId: user.id },
      include: { ingredient: true },
    });

    final = applyPantry(
      merged,
      pantry.map((item) => ({
        ingredientId: item.ingredientId,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit as Unit,
        ingredient: item.ingredient
          ? {
              gramsPerUnit: item.ingredient.gramsPerUnit as Record<string, number> | null,
              densityGPerMl: item.ingredient.densityGPerMl,
              defaultUnit: item.ingredient.defaultUnit as Unit,
            }
          : null,
      })),
    );
  }

  const list = await db.shoppingList.create({
    data: {
      userId: user.id,
      title: formatRange(from, to),
      fromDate: from,
      toDate: to,
      items: {
        create: final.map((item, index) => ({
          ingredientId: item.ingredientId,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          category: item.category,
          estCost: item.estCost,
          sourceRecipes: item.sources,
          pantryOffset: item.pantryOffsetGrams,
          // Things fully covered by the pantry start ticked rather than hidden,
          // so the shopper can see the decision and undo it in the shop.
          checked: item.coveredByPantry,
          sortOrder: index,
        })),
      },
    },
  });

  revalidatePath("/groceries");
  redirect(`/groceries/${list.id}`);
}

export async function toggleListItem(itemId: string) {
  const user = await requireUser();

  const item = await db.shoppingListItem.findFirst({
    where: { id: itemId, list: { userId: user.id } },
    select: { id: true, checked: true },
  });
  if (!item) return { error: "Not found." };

  await db.shoppingListItem.update({
    where: { id: item.id },
    data: { checked: !item.checked },
  });

  revalidatePath("/groceries");
  return { checked: !item.checked };
}

export async function addListItem(listId: string, name: string) {
  const user = await requireUser();
  const trimmed = name.trim();
  if (!trimmed) return { error: "Type something first." };

  const list = await db.shoppingList.findFirst({
    where: { id: listId, userId: user.id },
    select: { id: true },
  });
  if (!list) return { error: "List not found." };

  // Try to match a canonical ingredient so the item lands in the right aisle.
  const match = await db.ingredient.findFirst({
    where: {
      OR: [
        { name: { equals: trimmed, mode: "insensitive" } },
        { aliases: { has: trimmed.toLowerCase() } },
      ],
    },
  });

  await db.shoppingListItem.create({
    data: {
      listId,
      ingredientId: match?.id ?? null,
      name: match?.name ?? trimmed,
      quantity: 1,
      unit: match?.defaultUnit ?? "PIECE",
      category: match?.category ?? "OTHER",
    },
  });

  revalidatePath(`/groceries/${listId}`);
  return { ok: true };
}

export async function removeListItem(itemId: string) {
  const user = await requireUser();
  await db.shoppingListItem.deleteMany({
    where: { id: itemId, list: { userId: user.id } },
  });
  revalidatePath("/groceries");
  return { ok: true };
}

export async function archiveList(listId: string) {
  const user = await requireUser();
  await db.shoppingList.updateMany({
    where: { id: listId, userId: user.id },
    data: { archivedAt: new Date() },
  });
  revalidatePath("/groceries");
  redirect("/groceries");
}

/**
 * Moves everything ticked off a list into the pantry.
 *
 * This is what closes the loop: shop → pantry → next week's list is smaller.
 * Without it the pantry is a manual chore nobody keeps up with.
 */
export async function stockPantryFromList(listId: string) {
  const user = await requireUser();

  const items = await db.shoppingListItem.findMany({
    where: { listId, checked: true, list: { userId: user.id } },
    include: { ingredient: true },
  });

  if (items.length === 0) return { error: "Nothing ticked off yet." };

  for (const item of items) {
    const existing = item.ingredientId
      ? await db.pantryItem.findFirst({
          where: { userId: user.id, ingredientId: item.ingredientId, unit: item.unit },
        })
      : null;

    if (existing) {
      await db.pantryItem.update({
        where: { id: existing.id },
        data: { quantity: existing.quantity + item.quantity },
      });
    } else {
      await db.pantryItem.create({
        data: {
          userId: user.id,
          ingredientId: item.ingredientId,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          category: item.category,
          location: item.category === "FROZEN" ? "Freezer" : item.category === "DAIRY" ? "Fridge" : "Cupboard",
        },
      });
    }
  }

  revalidatePath("/pantry");
  revalidatePath("/groceries");
  return { ok: true, added: items.length };
}
