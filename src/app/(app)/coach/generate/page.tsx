import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { isAiConfigured } from "@/lib/ai/provider";
import { PageHeader } from "@/components/shell/page-header";
import { GenerateForm } from "@/components/coach/generate-form";

export const metadata = { title: "Generate a recipe" };

export default async function GeneratePage() {
  const user = await requireOnboardedUser();

  const [pantry, target] = await Promise.all([
    db.pantryItem.findMany({
      where: { userId: user.id },
      select: { name: true },
      orderBy: { name: "asc" },
      take: 40,
    }),
    db.nutritionTarget.findFirst({
      where: { userId: user.id },
      orderBy: { effectiveFrom: "desc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Generate a recipe"
        subtitle="Tell it what you have and what you're after"
      />

      <GenerateForm
        pantryNames={pantry.map((item) => item.name)}
        preferredCuisines={user.profile.preferredCuisines}
        preferredEquipment={user.profile.preferredEquipment}
        aiReady={isAiConfigured()}
        suggestedKcal={target ? Math.round(target.calories / 3.2) : undefined}
        suggestedProtein={target ? Math.round(target.proteinG / 3.2) : undefined}
        excluded={user.profile.dislikedIngredients}
        exceptions={user.profile.allowedExceptions}
      />
    </div>
  );
}
