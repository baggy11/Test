import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { groupByAisle, type AisleCategory } from "@/lib/units/merge";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { ShoppingListView } from "@/components/groceries/shopping-list-view";

export const metadata = { title: "Shopping list" };

export default async function ShoppingListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireOnboardedUser();

  const list = await db.shoppingList.findFirst({
    where: { id, userId: user.id },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });

  if (!list) notFound();

  const groups = groupByAisle(
    list.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      category: item.category as AisleCategory,
      checked: item.checked,
      estCost: item.estCost,
      pantryOffset: item.pantryOffset,
      sourceRecipes: (item.sourceRecipes ?? []) as Array<{
        recipeId: string;
        recipeTitle: string;
        servings: number;
      }>,
    })),
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/groceries">
          <ArrowLeft /> All lists
        </Link>
      </Button>

      <PageHeader
        title={list.title}
        subtitle={`${list.items.length} items across ${groups.length} ${groups.length === 1 ? "aisle" : "aisles"}`}
      />

      <ShoppingListView listId={list.id} groups={groups} archived={Boolean(list.archivedAt)} />
    </div>
  );
}
