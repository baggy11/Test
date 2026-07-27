import Link from "next/link";
import { ShoppingBasket } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { getPlanRange, getTargetForDate, totalsByDay, weekTotals } from "@/server/queries/planner";
import { addDays, formatRange, fromDateKey, startOfWeek, toDateKey, weekDates } from "@/lib/dates";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/shell/page-header";
import { WeekBoard } from "@/components/planner/week-board";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Meal planner" };

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week } = await searchParams;
  const user = await requireOnboardedUser();

  const weekStart = week ? startOfWeek(fromDateKey(week)) : startOfWeek(new Date());
  const weekEnd = addDays(weekStart, 6);
  const days = weekDates(weekStart);

  const [entries, target, recipeOptions] = await Promise.all([
    getPlanRange(user.id, weekStart, weekEnd),
    getTargetForDate(user.id, weekStart),
    db.recipe.findMany({
      where: { OR: [{ isPublic: true }, { authorId: user.id }] },
      select: {
        id: true, slug: true, title: true, imageUrl: true, accent: true, mealTypes: true,
        kcal: true, proteinG: true, prepMinutes: true, cookMinutes: true,
      },
      orderBy: { proteinG: "desc" },
      take: 200,
    }),
  ]);

  const dayTotals = totalsByDay(entries);
  const totals = weekTotals(entries);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meal planner"
        subtitle={formatRange(weekStart, weekEnd)}
        actions={
          <Button asChild size="sm">
            <Link href={`/groceries/new?from=${toDateKey(weekStart)}&to=${toDateKey(weekEnd)}`}>
              <ShoppingBasket /> Build shopping list
            </Link>
          </Button>
        }
      />

      <WeekBoard
        weekStartKey={toDateKey(weekStart)}
        days={days.map((date) => ({
          key: toDateKey(date),
          totals: dayTotals.get(toDateKey(date)) ?? null,
        }))}
        entries={entries}
        weekTotals={totals}
        target={
          target
            ? {
                calories: target.calories,
                proteinG: target.proteinG,
                carbsG: target.carbsG,
                fatG: target.fatG,
                fiberG: target.fiberG,
              }
            : null
        }
        recipeOptions={recipeOptions}
      />
    </div>
  );
}
