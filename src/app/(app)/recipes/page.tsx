import { Suspense } from "react";
import Link from "next/link";
import { ChefHat, Plus, Shuffle, Sparkles } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { getCollections, getRecipeFacets, searchRecipes, type RecipeSort } from "@/server/queries/recipes";
import { RecipeGrid } from "@/components/recipes/recipe-card";
import { RecipeFilterBar } from "@/components/recipes/recipe-filter-bar";
import { CollectionRail } from "@/components/recipes/collection-rail";
import { RecipeGridSkeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shell/page-header";

export const metadata = { title: "Recipes" };

interface SearchParams {
  q?: string;
  meal?: string;
  tags?: string;
  cuisine?: string;
  equipment?: string;
  maxKcal?: string;
  minProtein?: string;
  maxTime?: string;
  fav?: string;
  collection?: string;
  sort?: string;
}

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const user = await requireOnboardedUser();

  const facets = await getRecipeFacets();
  const collections = await getCollections(user.id);

  const hasFilters = Boolean(
    params.q || params.meal || params.tags || params.cuisine || params.equipment ||
    params.maxKcal || params.minProtein || params.maxTime || params.fav || params.collection,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recipes"
        subtitle={`${facets.cuisines.reduce((n, c) => n + c.count, 0)} recipes, filtered to what you actually like eating`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/recipes/random">
                <Shuffle /> Surprise me
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/coach/generate">
                <Sparkles /> Generate
              </Link>
            </Button>
          </>
        }
      />

      {!hasFilters && collections.length > 0 && <CollectionRail collections={collections} />}

      <RecipeFilterBar cuisines={facets.cuisines} maxKcal={facets.maxKcal} maxProtein={facets.maxProtein} />

      <Suspense fallback={<RecipeGridSkeleton />}>
        <Results params={params} userId={user.id} profile={user.profile} />
      </Suspense>
    </div>
  );
}

async function Results({
  params,
  userId,
  profile,
}: {
  params: SearchParams;
  userId: string;
  profile: {
    dislikedIngredients: string[];
    allowedExceptions: string[];
    lovedIngredients: string[];
    preferredCuisines: string[];
    preferredEquipment: string[];
  };
}) {
  const recipes = await searchRecipes(
    userId,
    {
      q: params.q,
      mealTypes: splitParam(params.meal),
      tags: splitParam(params.tags),
      cuisines: splitParam(params.cuisine),
      equipment: splitParam(params.equipment),
      maxKcal: params.maxKcal ? Number(params.maxKcal) : undefined,
      minProtein: params.minProtein ? Number(params.minProtein) : undefined,
      maxMinutes: params.maxTime ? Number(params.maxTime) : undefined,
      favouritesOnly: params.fav === "1",
      collectionSlug: params.collection,
      sort: (params.sort as RecipeSort) ?? "relevant",
    },
    profile,
  );

  // Time is the one filter that can't be pushed into SQL cleanly, because it is
  // the sum of two columns. Prisma can't order or filter on a computed sum
  // without raw SQL, and the result set here is already bounded.
  const maxTime = params.maxTime ? Number(params.maxTime) : undefined;
  const filtered = maxTime
    ? recipes.filter((r) => r.prepMinutes + r.cookMinutes <= maxTime)
    : recipes;

  if (filtered.length === 0) {
    return (
      <EmptyState
        icon={<ChefHat />}
        title="Nothing matches those filters"
        description="Try loosening one of them — the calorie ceiling and the time limit are usually the ones doing the damage."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/recipes">Clear filters</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] text-subtle-foreground">
        {filtered.length} {filtered.length === 1 ? "recipe" : "recipes"}
      </p>
      <RecipeGrid recipes={filtered} />
    </div>
  );
}

function splitParam(value?: string): string[] | undefined {
  if (!value) return undefined;
  const parts = value.split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}
