"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { slugify } from "@/lib/utils";
import { computeRecipeNutrition } from "@/lib/nutrition/recipe";
import type { Prisma, Unit } from "@prisma/client";

export async function toggleFavourite(recipeId: string) {
  const user = await requireUser();

  const existing = await db.favorite.findUnique({
    where: { userId_recipeId: { userId: user.id, recipeId } },
  });

  if (existing) {
    await db.favorite.delete({ where: { userId_recipeId: { userId: user.id, recipeId } } });
  } else {
    await db.favorite.create({ data: { userId: user.id, recipeId } });
  }

  revalidatePath("/recipes");
  return { favourited: !existing };
}

export async function logCooked(recipeId: string, rating?: number) {
  const user = await requireUser();
  await db.cookLog.create({ data: { userId: user.id, recipeId, rating: rating ?? null } });
  revalidatePath("/recipes");
  revalidatePath("/today");
}

const collectionSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).optional(),
});

export async function createCollection(formData: FormData) {
  const user = await requireUser();
  const parsed = collectionSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") || undefined,
  });
  if (!parsed.success) return { error: "Give the collection a name." };

  const base = slugify(parsed.data.name);
  // Collections are unique per user, so a collision only needs a numeric suffix.
  let slug = base;
  let attempt = 1;
  while (await db.collection.findUnique({ where: { userId_slug: { userId: user.id, slug } } })) {
    slug = `${base}-${++attempt}`;
  }

  await db.collection.create({
    data: {
      userId: user.id,
      slug,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    },
  });

  revalidatePath("/recipes");
  return { ok: true };
}

export async function toggleRecipeInCollection(collectionId: string, recipeId: string) {
  const user = await requireUser();

  // Ownership check — a collection id from the client is untrusted input.
  const collection = await db.collection.findFirst({
    where: { id: collectionId, userId: user.id },
    select: { id: true },
  });
  if (!collection) return { error: "Collection not found." };

  const existing = await db.collectionRecipe.findUnique({
    where: { collectionId_recipeId: { collectionId, recipeId } },
  });

  if (existing) {
    await db.collectionRecipe.delete({
      where: { collectionId_recipeId: { collectionId, recipeId } },
    });
  } else {
    await db.collectionRecipe.create({ data: { collectionId, recipeId } });
  }

  revalidatePath("/recipes");
  return { added: !existing };
}

// ---------------------------------------------------------------------------
// Creating and updating recipes
// ---------------------------------------------------------------------------

export interface RecipeWriteInput {
  title: string;
  subtitle?: string;
  description?: string;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  cuisine: string;
  mealTypes: string[];
  tags: string[];
  equipment: string[];
  imageUrl?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourcePlatform?:
    | "WEBSITE" | "INSTAGRAM" | "TIKTOK" | "YOUTUBE" | "FACEBOOK" | "PINTEREST" | "PASTED";
  origin?: "USER" | "IMPORTED" | "AI_GENERATED";
  ingredients: Array<{
    ingredientSlug: string;
    quantity: number;
    unit: Unit;
    note?: string;
    optional?: boolean;
  }>;
  steps: Array<{ text: string; timerSeconds?: number }>;
}

/**
 * The single write path for recipes.
 *
 * Every caller — the manual editor, the importer and the AI generator — goes
 * through here, which is what guarantees the denormalised nutrition columns and
 * the `containsFish` flag are always in step with the ingredient list.
 */
export async function saveRecipe(input: RecipeWriteInput, existingId?: string) {
  const user = await requireUser();

  const slugs = input.ingredients.map((i) => i.ingredientSlug);
  const ingredients = await db.ingredient.findMany({ where: { slug: { in: slugs } } });
  const bySlug = new Map(ingredients.map((i) => [i.slug, i]));

  const resolved = input.ingredients
    .map((ref) => {
      const ingredient = bySlug.get(ref.ingredientSlug);
      return ingredient ? { ...ref, ingredient } : null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (resolved.length === 0) {
    return { error: "None of those ingredients could be matched to the food database." };
  }

  const nutrition = computeRecipeNutrition(
    resolved.map((r) => ({
      quantity: r.quantity,
      unit: r.unit,
      ingredient: {
        kcalPer100g: r.ingredient.kcalPer100g,
        proteinPer100g: r.ingredient.proteinPer100g,
        carbsPer100g: r.ingredient.carbsPer100g,
        fatPer100g: r.ingredient.fatPer100g,
        fiberPer100g: r.ingredient.fiberPer100g,
        isFish: r.ingredient.isFish,
        gramsPerUnit: r.ingredient.gramsPerUnit as Record<string, number> | null,
        densityGPerMl: r.ingredient.densityGPerMl,
        defaultUnit: r.ingredient.defaultUnit,
      },
    })),
    input.servings,
  );

  // A hake recipe must stay visible to someone who has excluded fish, so the
  // exception is encoded as a tag at write time.
  const tags = [...new Set(input.tags)];
  if (nutrition.containsFish) {
    const hasHake = resolved.some((r) => r.ingredient.slug.includes("hake"));
    if (hasHake && !tags.includes("fish-hake")) tags.push("fish-hake");
  }

  const data: Prisma.RecipeUncheckedCreateInput = {
    slug: existingId ? undefined as unknown as string : await uniqueSlug(input.title),
    title: input.title,
    subtitle: input.subtitle ?? null,
    description: input.description ?? null,
    servings: input.servings,
    prepMinutes: input.prepMinutes,
    cookMinutes: input.cookMinutes,
    difficulty: input.difficulty,
    cuisine: input.cuisine,
    mealTypes: input.mealTypes,
    tags,
    equipment: input.equipment,
    imageUrl: input.imageUrl ?? null,
    sourceName: input.sourceName ?? null,
    sourceUrl: input.sourceUrl ?? null,
    sourcePlatform: input.sourcePlatform ?? null,
    origin: input.origin ?? "USER",
    authorId: user.id,
    // Imported and generated recipes are private by default — they may be
    // someone else's intellectual property, so they are not published.
    isPublic: false,
    kcal: nutrition.kcal,
    proteinG: nutrition.proteinG,
    carbsG: nutrition.carbsG,
    fatG: nutrition.fatG,
    fiberG: nutrition.fiberG,
    containsFish: nutrition.containsFish,
  };

  const recipe = existingId
    ? await db.recipe.update({
        where: { id: existingId, authorId: user.id },
        data: { ...data, slug: undefined },
      })
    : await db.recipe.create({ data });

  await db.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
  await db.recipeStep.deleteMany({ where: { recipeId: recipe.id } });

  await db.recipeIngredient.createMany({
    data: resolved.map((r, index) => ({
      recipeId: recipe.id,
      ingredientId: r.ingredient.id,
      quantity: r.quantity,
      unit: r.unit,
      note: r.note ?? null,
      optional: r.optional ?? false,
      sortOrder: index,
    })),
    skipDuplicates: true,
  });

  await db.recipeStep.createMany({
    data: input.steps.map((step, index) => ({
      recipeId: recipe.id,
      index,
      text: step.text,
      timerSeconds: step.timerSeconds ?? null,
    })),
  });

  revalidatePath("/recipes");
  return { ok: true, slug: recipe.slug, id: recipe.id, unresolved: nutrition.unresolved };
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || "recipe";
  let slug = base;
  let attempt = 1;
  while (await db.recipe.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${++attempt}`;
  }
  return slug;
}

export async function deleteRecipe(recipeId: string) {
  const user = await requireUser();
  await db.recipe.deleteMany({ where: { id: recipeId, authorId: user.id } });
  revalidatePath("/recipes");
}
