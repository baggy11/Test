import "server-only";

import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export interface RecipeFilters {
  q?: string;
  /** Ingredient slugs that must all appear. */
  ingredients?: string[];
  mealTypes?: string[];
  tags?: string[];
  cuisines?: string[];
  equipment?: string[];
  maxKcal?: number;
  minProtein?: number;
  maxMinutes?: number;
  difficulty?: string[];
  favouritesOnly?: boolean;
  collectionSlug?: string;
  sort?: RecipeSort;
}

export type RecipeSort =
  | "relevant"
  | "recent"
  | "quickest"
  | "protein-desc"
  | "kcal-asc"
  | "title";

export interface RecipePreferences {
  dislikedIngredients: string[];
  allowedExceptions: string[];
  lovedIngredients: string[];
  preferredCuisines: string[];
  preferredEquipment: string[];
}

const LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  imageUrl: true,
  accent: true,
  servings: true,
  prepMinutes: true,
  cookMinutes: true,
  difficulty: true,
  cuisine: true,
  mealTypes: true,
  tags: true,
  equipment: true,
  kcal: true,
  proteinG: true,
  carbsG: true,
  fatG: true,
  fiberG: true,
  containsFish: true,
  origin: true,
  createdAt: true,
} satisfies Prisma.RecipeSelect;

export type RecipeListItem = Prisma.RecipeGetPayload<{ select: typeof LIST_SELECT }> & {
  isFavourite: boolean;
};

/**
 * The library query.
 *
 * Filtering happens in SQL rather than in JavaScript. That matters more than it
 * looks: pulling every recipe and filtering in the render path would make the
 * library O(all recipes) on every keystroke and defeat the array GIN indexes.
 */
export async function searchRecipes(
  userId: string,
  filters: RecipeFilters,
  preferences?: RecipePreferences,
  limit = 60,
): Promise<RecipeListItem[]> {
  const where: Prisma.RecipeWhereInput = {
    OR: [{ isPublic: true }, { authorId: userId }],
  };
  const and: Prisma.RecipeWhereInput[] = [];

  if (filters.q?.trim()) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { subtitle: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { cuisine: { contains: q, mode: "insensitive" } },
        { tags: { has: q.toLowerCase() } },
        // Searching by ingredient name is the query people actually type —
        // "what can I do with feta" — so it has to hit the join.
        { ingredients: { some: { ingredient: { name: { contains: q, mode: "insensitive" } } } } },
      ],
    });
  }

  if (filters.ingredients?.length) {
    // Every named ingredient must be present, so one `some` per slug.
    for (const slug of filters.ingredients) {
      and.push({ ingredients: { some: { ingredient: { slug } } } });
    }
  }

  if (filters.mealTypes?.length) and.push({ mealTypes: { hasSome: filters.mealTypes } });
  if (filters.tags?.length) and.push({ tags: { hasEvery: filters.tags } });
  if (filters.equipment?.length) and.push({ equipment: { hasSome: filters.equipment } });
  if (filters.cuisines?.length) and.push({ cuisine: { in: filters.cuisines } });
  if (filters.difficulty?.length) {
    and.push({ difficulty: { in: filters.difficulty as Prisma.EnumDifficultyFilter["in"] } });
  }
  if (filters.maxKcal) and.push({ kcal: { lte: filters.maxKcal } });
  if (filters.minProtein) and.push({ proteinG: { gte: filters.minProtein } });
  if (filters.favouritesOnly) and.push({ favorites: { some: { userId } } });
  if (filters.collectionSlug) {
    and.push({ collections: { some: { collection: { slug: filters.collectionSlug, userId } } } });
  }

  // Food preferences are enforced here, not in the UI, so they hold for every
  // caller. The exception list is what makes "no fish, except hake" expressible
  // — a blanket `containsFish: false` would wrongly hide every hake recipe.
  if (preferences?.dislikedIngredients.includes("fish")) {
    const exceptionTags = preferences.allowedExceptions.map((e) => `fish-${e.toLowerCase()}`);
    and.push(
      exceptionTags.length > 0
        ? { OR: [{ containsFish: false }, { tags: { hasSome: exceptionTags } }] }
        : { containsFish: false },
    );
  }

  if (and.length > 0) where.AND = and;

  const recipes = await db.recipe.findMany({
    where,
    select: LIST_SELECT,
    orderBy: orderByFor(filters.sort),
    take: limit,
  });

  const favourites = await db.favorite.findMany({
    where: { userId, recipeId: { in: recipes.map((r) => r.id) } },
    select: { recipeId: true },
  });
  const favouriteIds = new Set(favourites.map((f) => f.recipeId));

  const withFlags = recipes.map((r) => ({ ...r, isFavourite: favouriteIds.has(r.id) }));

  // "Relevant" is a preference-aware re-rank rather than a filter. Floating
  // loved cuisines and equipment up keeps the library feeling personal without
  // hiding anything, which is what stops it going repetitive.
  if ((filters.sort ?? "relevant") === "relevant" && preferences) {
    return withFlags.sort((a, b) => affinity(b, preferences) - affinity(a, preferences));
  }

  return withFlags;
}

function affinity(recipe: RecipeListItem, preferences: RecipePreferences): number {
  let score = 0;
  if (preferences.preferredCuisines.includes(recipe.cuisine)) score += 3;
  if (recipe.equipment.some((e) => preferences.preferredEquipment.includes(e))) score += 2;
  if (recipe.tags.includes("high-protein")) score += 1;
  if (recipe.isFavourite) score += 4;
  // Protein density, gently — enough to break ties toward the goal.
  score += Math.min(recipe.proteinG / 20, 2.5);
  return score;
}

function orderByFor(sort: RecipeSort = "relevant"): Prisma.RecipeOrderByWithRelationInput[] {
  switch (sort) {
    case "recent":
      return [{ createdAt: "desc" }];
    case "quickest":
      return [{ prepMinutes: "asc" }, { cookMinutes: "asc" }];
    case "protein-desc":
      return [{ proteinG: "desc" }];
    case "kcal-asc":
      return [{ kcal: "asc" }];
    case "title":
      return [{ title: "asc" }];
    default:
      return [{ proteinG: "desc" }];
  }
}

export async function getRecipeBySlug(slug: string, userId: string) {
  const recipe = await db.recipe.findUnique({
    where: { slug },
    include: {
      ingredients: {
        include: { ingredient: true },
        orderBy: { sortOrder: "asc" },
      },
      steps: { orderBy: { index: "asc" } },
      favorites: { where: { userId }, select: { userId: true } },
      collections: {
        where: { collection: { userId } },
        include: { collection: { select: { id: true, name: true, slug: true } } },
      },
    },
  });

  if (!recipe) return null;
  if (!recipe.isPublic && recipe.authorId !== userId) return null;

  const lastCooked = await db.cookLog.findFirst({
    where: { userId, recipeId: recipe.id },
    orderBy: { cookedAt: "desc" },
    select: { cookedAt: true, rating: true },
  });

  return {
    ...recipe,
    isFavourite: recipe.favorites.length > 0,
    lastCooked,
  };
}

export type RecipeDetail = NonNullable<Awaited<ReturnType<typeof getRecipeBySlug>>>;

/** Distinct facet values, so filter chips only offer things that exist. */
export async function getRecipeFacets() {
  const [cuisines, aggregate] = await Promise.all([
    db.recipe.groupBy({ by: ["cuisine"], _count: true, orderBy: { _count: { cuisine: "desc" } } }),
    db.recipe.aggregate({ _max: { kcal: true, proteinG: true } }),
  ]);

  return {
    cuisines: cuisines.map((c) => ({ value: c.cuisine, count: c._count })),
    maxKcal: Math.ceil((aggregate._max.kcal ?? 1000) / 50) * 50,
    maxProtein: Math.ceil((aggregate._max.proteinG ?? 60) / 5) * 5,
  };
}

export async function getCollections(userId: string) {
  return db.collection.findMany({
    where: { userId },
    orderBy: { sortOrder: "asc" },
    include: {
      _count: { select: { recipes: true } },
      recipes: {
        take: 4,
        orderBy: { sortOrder: "asc" },
        include: {
          recipe: { select: { id: true, imageUrl: true, accent: true, title: true } },
        },
      },
    },
  });
}

export async function getRecentlyCooked(userId: string, take = 8) {
  const logs = await db.cookLog.findMany({
    where: { userId },
    orderBy: { cookedAt: "desc" },
    distinct: ["recipeId"],
    take,
    include: { recipe: { select: LIST_SELECT } },
  });
  return logs.map((log) => ({ ...log.recipe, isFavourite: false, cookedAt: log.cookedAt }));
}
