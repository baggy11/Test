import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/provider";
import { PageHeader } from "@/components/shell/page-header";
import { ImproveForm } from "@/components/coach/improve-form";

export const metadata = { title: "Rewrite a recipe" };

export default async function ImprovePage({
  searchParams,
}: {
  searchParams: Promise<{ recipe?: string }>;
}) {
  const { recipe: recipeSlug } = await searchParams;
  const user = await requireOnboardedUser();

  const recipes = await db.recipe.findMany({
    where: { OR: [{ isPublic: true }, { authorId: user.id }] },
    select: { id: true, slug: true, title: true, kcal: true, proteinG: true },
    orderBy: { title: "asc" },
    take: 300,
  });

  const preselected = recipeSlug ? recipes.find((r) => r.slug === recipeSlug)?.id : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Rewrite a recipe"
        subtitle="Same dish, adjusted to fit how you're eating and cooking"
      />
      <ImproveForm recipes={recipes} preselectedId={preselected} aiReady={isAiConfigured()} />
    </div>
  );
}
