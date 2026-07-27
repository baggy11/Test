import Link from "next/link";
import { ChefHat, Refrigerator } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { groupByAisle, type AisleCategory } from "@/lib/units/merge";
import { searchRecipes } from "@/server/queries/recipes";
import { PageHeader } from "@/components/shell/page-header";
import { PantryView } from "@/components/pantry/pantry-view";
import { RecipeCard } from "@/components/recipes/recipe-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Pantry" };

export default async function PantryPage() {
  const user = await requireOnboardedUser();

  const items = await db.pantryItem.findMany({
    where: { userId: user.id },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: { ingredient: { select: { slug: true } } },
  });

  const groups = groupByAisle(
    items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category as AisleCategory,
      location: item.location,
      expiresAt: item.expiresAt,
    })),
  );

  // "Cook what you have": recipes whose ingredients you already own the most of.
  // Capped at the six most-stocked ingredients so the query stays a targeted
  // lookup rather than an unbounded intersection.
  const pantrySlugs = items
    .map((item) => item.ingredient?.slug)
    .filter((slug): slug is string => Boolean(slug))
    .slice(0, 6);

  const suggestions = pantrySlugs.length
    ? await searchRecipes(user.id, { ingredients: pantrySlugs.slice(0, 2) }, user.profile, 8)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pantry"
        subtitle="What you already own — subtracted from every shopping list you build"
      />

      {items.length === 0 ? (
        <EmptyState
          icon={<Refrigerator />}
          title="Your pantry is empty"
          description="Add the staples you keep around — rice, oats, olive oil, whatever's in the freezer. Shopping lists then only ask for what you're actually missing."
        />
      ) : (
        <PantryView groups={groups} />
      )}

      {suggestions.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ChefHat className="size-4 text-muted-foreground" />
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">
              Cook with what you have
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4">
            {suggestions.slice(0, 4).map((recipe, index) => (
              <RecipeCard key={recipe.id} recipe={recipe} index={index} />
            ))}
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/recipes">Browse everything</Link>
          </Button>
        </section>
      )}
    </div>
  );
}
