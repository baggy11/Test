"use client";

import * as React from "react";
import { cn, round } from "@/lib/utils";
import { MACROS, type MacroKey } from "@/lib/nutrition/macros";

export interface MacroBarProps {
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  /** Show gram values beneath the bar. Required relief for the carbs swatch,
   *  which sits below 3:1 on a light surface — never turn this off without
   *  providing the numbers somewhere else on screen. */
  showValues?: boolean;
  height?: number;
  className?: string;
}

/**
 * Energy-share bar: what proportion of this meal's calories each macro supplies.
 *
 * Deliberately weighted by *calories*, not grams. A 30 g/30 g protein-and-fat
 * split is not a half-and-half meal — the fat carries more than twice the energy
 * — and a gram-weighted bar would say otherwise. Fibre is shown as a value but
 * excluded from the bar, because it is a subset of carbohydrate and would be
 * double-counted.
 */
export function MacroBar({
  proteinG,
  carbsG,
  fatG,
  fiberG,
  showValues = true,
  height = 8,
  className,
}: MacroBarProps) {
  const segments = React.useMemo(() => {
    const raw: Array<{ key: MacroKey; grams: number; kcal: number }> = [
      { key: "protein", grams: proteinG, kcal: proteinG * 4 },
      { key: "carbs", grams: carbsG, kcal: carbsG * 4 },
      { key: "fat", grams: fatG, kcal: fatG * 9 },
    ];
    const total = raw.reduce((sum, s) => sum + s.kcal, 0);
    if (total <= 0) return [];
    return raw.map((s) => ({ ...s, pct: (s.kcal / total) * 100 }));
  }, [proteinG, carbsG, fatG]);

  if (segments.length === 0) {
    return <div className={cn("rounded-full bg-surface-sunken", className)} style={{ height }} />;
  }

  return (
    <div className={cn("space-y-2", className)}>
      {/* The 2px gap between segments is surface colour doing the separating —
          a stroke around each segment would add ink that isn't data. */}
      <div className="flex w-full overflow-hidden rounded-full" style={{ height, gap: 2 }}>
        {segments.map((s) => (
          <div
            key={s.key}
            className="h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${s.pct}%`,
              backgroundColor: MACROS[s.key].color,
              minWidth: s.pct > 0 ? 3 : 0,
            }}
          />
        ))}
      </div>

      {showValues && (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          {segments.map((s) => (
            <MacroValue key={s.key} macroKey={s.key} grams={s.grams} />
          ))}
          {fiberG !== undefined && fiberG > 0 && (
            <MacroValue macroKey="fiber" grams={fiberG} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A macro readout. The dot carries the identity colour; the text stays in ink
 * tokens, because a light categorical hue is illegible as text on the surface.
 */
export function MacroValue({
  macroKey,
  grams,
  size = "sm",
}: {
  macroKey: MacroKey;
  grams: number;
  size?: "xs" | "sm";
}) {
  const macro = MACROS[macroKey];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-muted-foreground",
        size === "xs" ? "text-[11px]" : "text-[12.5px]",
      )}
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: macro.color }}
        aria-hidden
      />
      <span className="font-medium text-foreground tabular">{round(grams)}g</span>
      <span>{macro.shortLabel}</span>
    </span>
  );
}
