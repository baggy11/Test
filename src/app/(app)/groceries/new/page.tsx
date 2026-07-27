import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { addDays, formatRange, fromDateKey, startOfWeek, toDateKey } from "@/lib/dates";
import { PageHeader } from "@/components/shell/page-header";
import { GenerateListForm } from "@/components/groceries/generate-list-form";

export const metadata = { title: "New shopping list" };

export default async function NewListPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { from, to } = await searchParams;
  const user = await requireOnboardedUser();

  const defaultFrom = from ? fromDateKey(from) : startOfWeek(new Date());
  const defaultTo = to ? fromDateKey(to) : addDays(defaultFrom, 6);

  const [plannedCount, pantryCount] = await Promise.all([
    db.mealPlanEntry.count({
      where: { userId: user.id, date: { gte: defaultFrom, lte: defaultTo }, recipeId: { not: null } },
    }),
    db.pantryItem.count({ where: { userId: user.id } }),
  ]);

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <PageHeader
        title="Build a shopping list"
        subtitle={formatRange(defaultFrom, defaultTo)}
      />

      <GenerateListForm
        fromKey={toDateKey(defaultFrom)}
        toKey={toDateKey(defaultTo)}
        plannedCount={plannedCount}
        pantryCount={pantryCount}
      />
    </div>
  );
}
