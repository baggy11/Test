"use client";

import { MACROS, type MacroSet } from "@/lib/nutrition/macros";
import { fromDateKey, isToday } from "@/lib/dates";
import { ColumnChart } from "@/components/charts/column-chart";

/**
 * Calories across the week, split by macro.
 *
 * Eaten days show the real split; future days show what is planned. They're the
 * same encoding on purpose — the question this chart answers is "is my week
 * going to add up?", and that only works if plan and reality are comparable.
 */
export function WeekCalories({
  days,
  target,
}: {
  days: Array<{ key: string; eaten: MacroSet; planned: MacroSet }>;
  target: number | null;
}) {
  const data = days.map((day) => {
    const date = fromDateKey(day.key);
    // Once anything is eaten, that's the day's truth. Before that, the plan is
    // the best estimate available.
    const source = day.eaten.kcal > 0 ? day.eaten : day.planned;

    return {
      label: date.toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" }),
      sublabel: isToday(date) ? "today" : undefined,
      segments: [
        { key: "protein", value: source.proteinG * 4, color: MACROS.protein.color, label: "Protein" },
        { key: "carbs", value: source.carbsG * 4, color: MACROS.carbs.color, label: "Carbs" },
        { key: "fat", value: source.fatG * 9, color: MACROS.fat.color, label: "Fat" },
      ],
    };
  });

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">This week</h2>
        <div className="flex items-center gap-3">
          {(["protein", "carbs", "fat"] as const).map((key) => (
            <span key={key} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: MACROS[key].color }}
                aria-hidden
              />
              {MACROS[key].shortLabel}
            </span>
          ))}
        </div>
      </div>

      <ColumnChart
        data={data}
        height={170}
        goal={target ?? undefined}
        goalLabel={target ? "target" : undefined}
        valueFormatter={(value) => `${Math.round(value)} kcal`}
        ariaLabel="Calories by day this week, split by macronutrient"
      />
    </section>
  );
}
