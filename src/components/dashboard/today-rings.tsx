"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn, round } from "@/lib/utils";
import { MACROS, type MacroSet } from "@/lib/nutrition/macros";
import { ProgressRing } from "@/components/charts/progress-ring";

/**
 * The daily hero.
 *
 * One ring for energy (the headline) and three meters for the macros. Deliberately
 * *not* four rings: four concentric or side-by-side rings force the reader to
 * compare arc lengths, which people are bad at. A ring for the one number that
 * matters, bars for the ones that need comparing against a target.
 *
 * "Planned" is shown as a ghost arc behind "eaten", so you can see at a glance
 * whether the rest of today's plan will land you on target.
 */
export function TodayRings({
  eaten,
  planned,
  target,
}: {
  eaten: MacroSet;
  planned: MacroSet;
  target: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number };
}) {
  const reduceMotion = useReducedMotion();
  const remaining = target.calories - eaten.kcal;
  const projected = planned.kcal;

  const macroRows = [
    { macroKey: "protein" as const, eaten: eaten.proteinG, planned: planned.proteinG, target: target.proteinG },
    { macroKey: "carbs" as const, eaten: eaten.carbsG, planned: planned.carbsG, target: target.carbsG },
    { macroKey: "fat" as const, eaten: eaten.fatG, planned: planned.fatG, target: target.fatG },
    { macroKey: "fiber" as const, eaten: eaten.fiberG, planned: planned.fiberG, target: target.fiberG },
  ];

  return (
    <section className="rounded-3xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-8">
        <motion.div
          initial={reduceMotion ? false : { scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="shrink-0"
        >
          <ProgressRing
            value={eaten.kcal}
            goal={target.calories}
            size={168}
            thickness={13}
            label={`${Math.round(eaten.kcal)} of ${target.calories} calories eaten`}
          >
            {/* Hero figure: proportional figures, not tabular — tabular makes a
                display-size number look gappy. */}
            <span className="text-[38px] font-semibold leading-none tracking-[-0.03em]">
              {Math.round(Math.abs(remaining))}
            </span>
            <span className="mt-1 text-[11.5px] text-muted-foreground">
              kcal {remaining >= 0 ? "left" : "over"}
            </span>
          </ProgressRing>
        </motion.div>

        <div className="w-full flex-1 space-y-3">
          <div className="flex items-baseline justify-between border-b border-border pb-2.5">
            <span className="text-[12.5px] text-muted-foreground">Eaten</span>
            <span className="text-[13px] font-medium tabular">
              {Math.round(eaten.kcal)}
              <span className="font-normal text-subtle-foreground"> / {target.calories} kcal</span>
            </span>
          </div>

          {macroRows.map((row) => (
            <MacroMeter key={row.macroKey} {...row} />
          ))}

          {projected > eaten.kcal && (
            <p className="pt-1 text-[11.5px] text-subtle-foreground">
              Everything planned today comes to{" "}
              <span className="font-medium text-foreground tabular">{Math.round(projected)} kcal</span>
              {" · "}
              <span className="tabular">{round(planned.proteinG)}g protein</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function MacroMeter({
  macroKey,
  eaten,
  planned,
  target,
}: {
  macroKey: keyof typeof MACROS;
  eaten: number;
  planned: number;
  target: number;
}) {
  const macro = MACROS[macroKey];
  const eatenPct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0;
  const plannedPct = target > 0 ? Math.min(100, (planned / target) * 100) : 0;
  const hit = eaten >= target * 0.95;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ backgroundColor: macro.color }} aria-hidden />
          <span className="text-muted-foreground">{macro.label}</span>
        </span>
        <span className={cn("tabular", hit ? "font-medium text-foreground" : "text-muted-foreground")}>
          {Math.round(eaten)}
          <span className="text-subtle-foreground"> / {Math.round(target)}g</span>
        </span>
      </div>

      <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-sunken">
        {/* Ghost bar: what today's remaining plan would add. Kept faint — at
            higher opacity it reads as progress already made, which is a lie. */}
        <div
          className="absolute inset-y-0 left-0 rounded-full opacity-[0.18] transition-[width] duration-500"
          style={{ width: `${plannedPct}%`, backgroundColor: macro.color }}
        />
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ backgroundColor: macro.color }}
          initial={{ width: 0 }}
          animate={{ width: `${eatenPct}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}
