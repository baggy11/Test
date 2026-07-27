import Link from "next/link";
import { Plus, ShoppingBasket } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { relativeTime, formatCurrency, pluralise } from "@/lib/utils";
import { addDays, startOfWeek, toDateKey } from "@/lib/dates";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Shopping lists" };

export default async function GroceriesPage() {
  const user = await requireOnboardedUser();

  const lists = await db.shoppingList.findMany({
    where: { userId: user.id },
    orderBy: [{ archivedAt: "asc" }, { createdAt: "desc" }],
    include: {
      items: { select: { checked: true, estCost: true } },
    },
    take: 20,
  });

  const thisWeek = startOfWeek(new Date());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shopping"
        subtitle="Lists built from your plan, merged and grouped by aisle"
        actions={
          <Button asChild size="sm">
            <Link
              href={`/groceries/new?from=${toDateKey(thisWeek)}&to=${toDateKey(addDays(thisWeek, 6))}`}
            >
              <Plus /> New list
            </Link>
          </Button>
        }
      />

      {lists.length === 0 ? (
        <EmptyState
          icon={<ShoppingBasket />}
          title="No shopping lists yet"
          description="Plan a few meals, then generate a list. Quantities in grams, pounds and “two chicken breasts” all merge into one line, minus whatever's already in your pantry."
          action={
            <Button asChild size="sm">
              <Link href="/planner">Go to the planner</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {lists.map((list) => {
            const total = list.items.length;
            const done = list.items.filter((i) => i.checked).length;
            const cost = list.items.reduce((sum, i) => sum + (i.estCost ?? 0), 0);
            const complete = total > 0 && done === total;

            return (
              <Link
                key={list.id}
                href={`/groceries/${list.id}`}
                className="group rounded-2xl border border-border bg-card p-4 transition-shadow duration-300 hover:shadow-elevation-medium"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-medium">{list.title}</p>
                    <p className="text-[11.5px] text-subtle-foreground">
                      {relativeTime(list.createdAt)}
                    </p>
                  </div>
                  {list.archivedAt ? (
                    <Badge variant="outline">Done</Badge>
                  ) : complete ? (
                    <Badge variant="success">Ready</Badge>
                  ) : null}
                </div>

                <div className="mb-2 h-1 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
                  />
                </div>

                <div className="flex items-baseline justify-between text-[12px] text-muted-foreground">
                  <span className="tabular">
                    {done}/{total} {pluralise(total, "item")}
                  </span>
                  {cost > 0 && (
                    <span className="tabular">≈ {formatCurrency(cost)}</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
