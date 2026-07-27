"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, UtensilsCrossed } from "lucide-react";
import { cn, formatKcal, round } from "@/lib/utils";
import { MEAL_SLOTS, SLOT_LABELS, type MealSlotKey } from "@/lib/dates";
import type { PlanEntryView } from "@/server/queries/planner";
import { RecipeImage } from "@/components/recipes/recipe-image";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { toggleEaten } from "@/server/actions/planner";

/**
 * Today's meals.
 *
 * This is the entire food-logging interface: tap the circle on something you
 * already planned and it becomes intake. No search, no barcode, no portion
 * dialog — that friction is why people abandon tracking apps in week two.
 */
export function TodayMeals({
  entries,
  dateKey,
}: {
  entries: PlanEntryView[];
  dateKey: string;
}) {
  const router = useRouter();
  const [local, setLocal] = React.useState(entries);

  React.useEffect(() => setLocal(entries), [entries]);

  const bySlot = React.useMemo(() => {
    const map = new Map<MealSlotKey, PlanEntryView[]>();
    for (const entry of local) {
      const bucket = map.get(entry.slot);
      if (bucket) bucket.push(entry);
      else map.set(entry.slot, [entry]);
    }
    return map;
  }, [local]);

  if (local.length === 0) {
    return (
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">Today&rsquo;s meals</h2>
        <EmptyState
          compact
          icon={<UtensilsCrossed />}
          title="Nothing planned for today"
          description="Add a couple of meals and everything else on this page fills itself in."
          action={
            <Button asChild size="sm">
              <Link href="/planner">Open the planner</Link>
            </Button>
          }
        />
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Today&rsquo;s meals</h2>
        <Button asChild variant="ghost" size="xs">
          <Link href="/planner">
            <Plus /> Add
          </Link>
        </Button>
      </div>

      <div className="divide-y divide-border/60">
        {MEAL_SLOTS.map((slot) => {
          const slotEntries = bySlot.get(slot) ?? [];
          if (slotEntries.length === 0) return null;

          return (
            <div key={slot} className="px-5 py-3">
              <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-subtle-foreground">
                {SLOT_LABELS[slot]}
              </p>

              <ul className="space-y-2">
                {slotEntries.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        setLocal((current) =>
                          current.map((e) => (e.id === entry.id ? { ...e, eaten: !e.eaten } : e)),
                        );
                        await toggleEaten(entry.id);
                        router.refresh();
                      }}
                      aria-label={entry.eaten ? "Mark as not eaten" : "Mark as eaten"}
                      aria-pressed={entry.eaten}
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200 active:scale-90",
                        entry.eaten
                          ? "border-[var(--success)] bg-[var(--success)] text-[var(--success-foreground)]"
                          : "border-border-strong text-transparent hover:border-primary",
                      )}
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </button>

                    {entry.recipe && (
                      <RecipeImage
                        src={entry.recipe.imageUrl}
                        alt={entry.recipe.title}
                        accent={entry.recipe.accent}
                        rounded="rounded-lg"
                        sizes="40px"
                        className="size-10 shrink-0"
                      />
                    )}

                    <div className={cn("min-w-0 flex-1 transition-opacity", entry.eaten && "opacity-55")}>
                      {entry.recipe ? (
                        <Link
                          href={`/recipes/${entry.recipe.slug}`}
                          className="block truncate text-[13.5px] font-medium hover:underline"
                        >
                          {entry.recipe.title}
                        </Link>
                      ) : (
                        <span className="block truncate text-[13.5px] font-medium">
                          {entry.customTitle}
                        </span>
                      )}
                      <p className="text-[11.5px] text-subtle-foreground tabular">
                        {formatKcal(entry.macros.kcal)} kcal · {round(entry.macros.proteinG)}g protein
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
