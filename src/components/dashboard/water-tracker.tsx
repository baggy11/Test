"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Droplets, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { logWater } from "@/server/actions/logs";

const GLASS_ML = 250;

export function WaterTracker({
  dateKey,
  currentMl,
  goalMl,
}: {
  dateKey: string;
  currentMl: number;
  goalMl: number;
}) {
  const [ml, setMl] = React.useState(currentMl);
  React.useEffect(() => setMl(currentMl), [currentMl]);

  const glasses = Math.ceil(goalMl / GLASS_ML);
  const filled = Math.floor(ml / GLASS_ML);
  const pct = Math.min(100, (ml / goalMl) * 100);

  // Debounce the write: tapping "+" five times quickly should be one round-trip,
  // not five.
  const pendingRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const commit = (next: number) => {
    const clamped = Math.max(0, next);
    setMl(clamped);
    clearTimeout(pendingRef.current);
    pendingRef.current = setTimeout(() => void logWater(dateKey, clamped), 600);
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Droplets className="size-4 text-muted-foreground" />
          <h2 className="text-[13.5px] font-medium">Water</h2>
        </div>
        <span className="text-[12.5px] text-muted-foreground tabular">
          <span className="font-medium text-foreground">{(ml / 1000).toFixed(1)}</span> /{" "}
          {(goalMl / 1000).toFixed(1)} L
        </span>
      </div>

      {/* Glasses rather than a bar: a countable unit is easier to act on than a
          percentage, and tapping a glass is a more natural gesture than a slider. */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {Array.from({ length: glasses }, (_, i) => {
          const isFilled = i < filled;
          return (
            <button
              key={i}
              type="button"
              onClick={() => commit((i + 1) * GLASS_ML)}
              aria-label={`Set water to ${((i + 1) * GLASS_ML) / 1000} litres`}
              className={cn(
                "h-7 w-5 rounded-[5px] border-2 transition-all duration-200 active:scale-90",
                isFilled
                  ? "border-transparent bg-[color-mix(in_oklch,var(--macro-fiber)_75%,var(--primary))]"
                  : "border-border-strong bg-transparent hover:border-primary",
              )}
            />
          );
        })}
      </div>

      <div className="mb-3 h-1 overflow-hidden rounded-full bg-surface-sunken">
        <motion.div
          className="h-full rounded-full bg-[color-mix(in_oklch,var(--macro-fiber)_75%,var(--primary))]"
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => commit(ml - GLASS_ML)}
          disabled={ml <= 0}
        >
          <Minus /> Glass
        </Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={() => commit(ml + GLASS_ML)}>
          <Plus /> Glass
        </Button>
      </div>
    </section>
  );
}
