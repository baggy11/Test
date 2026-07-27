import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sparkline } from "./sparkline";

export interface StatTileProps {
  label: string;
  value: string;
  unit?: string;
  delta?: {
    value: string;
    direction: "up" | "down" | "flat";
    /** Whether "up" is the good direction for this metric. Weight going down is
     *  good while protein going up is good, so the tile can't assume. */
    upIsGood?: boolean;
    period?: string;
  };
  trend?: number[];
  trendColor?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function StatTile({
  label,
  value,
  unit,
  delta,
  trend,
  trendColor,
  icon,
  className,
}: StatTileProps) {
  const deltaTone = (() => {
    if (!delta || delta.direction === "flat") return "text-muted-foreground";
    const good = delta.upIsGood ?? true;
    const isGood = delta.direction === "up" ? good : !good;
    return isGood ? "text-[var(--success)]" : "text-muted-foreground";
  })();

  const DeltaIcon =
    delta?.direction === "up" ? ArrowUpRight : delta?.direction === "down" ? ArrowDownRight : Minus;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium text-muted-foreground">{label}</span>
        {icon && <span className="text-subtle-foreground [&_svg]:size-4">{icon}</span>}
      </div>

      <div className="flex items-baseline gap-1.5">
        {/* Proportional figures: tabular-nums would make a display-size number
            look loose. Tabular is for columns, not headline values. */}
        <span className="text-[26px] font-semibold leading-none tracking-[-0.02em]">{value}</span>
        {unit && <span className="text-[13px] text-muted-foreground">{unit}</span>}
      </div>

      {(delta || trend) && (
        <div className="flex items-end justify-between gap-3">
          {delta ? (
            <span className={cn("inline-flex items-center gap-0.5 text-[12px] font-medium", deltaTone)}>
              <DeltaIcon className="size-3.5" />
              <span className="tabular">{delta.value}</span>
              {delta.period && (
                <span className="ml-1 font-normal text-subtle-foreground">{delta.period}</span>
              )}
            </span>
          ) : (
            <span />
          )}
          {trend && trend.length > 1 && (
            <div className="w-20 shrink-0">
              <Sparkline values={trend} color={trendColor} height={24} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
