"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ColumnDatum {
  label: string;
  /** Sub-label shown under the axis, e.g. a date. */
  sublabel?: string;
  segments: Array<{ key: string; value: number; color: string; label: string }>;
}

export interface ColumnChartProps {
  data: ColumnDatum[];
  height?: number;
  goal?: number;
  goalLabel?: string;
  valueFormatter?: (v: number) => string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Stacked columns with per-column hover.
 *
 * Bars cap at 24px and never fill their band — the leftover is air, which is
 * what stops a week view reading as a solid block. Segments are separated by a
 * 2px surface gap rather than a stroke.
 */
export function ColumnChart({
  data,
  height = 200,
  goal,
  goalLabel,
  valueFormatter = (v) => String(Math.round(v)),
  className,
  ariaLabel,
}: ColumnChartProps) {
  const [hover, setHover] = React.useState<number | null>(null);

  const totals = data.map((d) => d.segments.reduce((sum, s) => sum + s.value, 0));
  const max = Math.max(...totals, goal ?? 0, 1) * 1.12;

  return (
    <div className={cn("w-full", className)}>
      <div
        className="relative flex items-end justify-between gap-1"
        style={{ height }}
        role="img"
        aria-label={ariaLabel}
      >
        {goal !== undefined && (
          <div
            className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-border-strong"
            style={{ bottom: `${(goal / max) * 100}%` }}
          >
            {goalLabel && (
              <span className="absolute right-0 -top-4 text-[10px] font-medium text-subtle-foreground">
                {goalLabel}
              </span>
            )}
          </div>
        )}

        {data.map((d, i) => {
          const total = totals[i]!;
          const isHovered = hover === i;
          return (
            <div
              key={`${d.label}-${i}`}
              className="group relative flex h-full flex-1 cursor-default flex-col justify-end"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              {/* Hit target spans the full column height, not just the bar —
                  hovering a short bar shouldn't require pixel hunting. */}
              <div className="absolute inset-0" aria-hidden />

              <div
                className="relative mx-auto flex w-full max-w-6 flex-col-reverse justify-start gap-0.5 transition-opacity duration-200"
                style={{
                  height: `${(total / max) * 100}%`,
                  opacity: hover === null || isHovered ? 1 : 0.45,
                }}
              >
                {d.segments.map((s, si) => (
                  <div
                    key={s.key}
                    className={cn(
                      "w-full",
                      // Only the topmost segment gets rounded ends; the stack
                      // meets the baseline square.
                      si === d.segments.length - 1 && "rounded-t-[4px]",
                    )}
                    style={{
                      height: `${total > 0 ? (s.value / total) * 100 : 0}%`,
                      backgroundColor: s.color,
                    }}
                  />
                ))}
              </div>

              {isHovered && total > 0 && (
                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] text-background shadow-elevation-medium">
                  <div className="mb-1 font-semibold tabular">{valueFormatter(total)}</div>
                  {d.segments.map((s) => (
                    <div key={s.key} className="flex items-center gap-1.5 opacity-80">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.label}</span>
                      <span className="ml-auto pl-2 tabular">{Math.round(s.value)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between gap-1">
        {data.map((d, i) => (
          <div key={`${d.label}-label-${i}`} className="flex-1 text-center">
            <div
              className={cn(
                "text-[11px] font-medium transition-colors",
                hover === i ? "text-foreground" : "text-subtle-foreground",
              )}
            >
              {d.label}
            </div>
            {d.sublabel && (
              <div className="text-[10px] text-subtle-foreground">{d.sublabel}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
