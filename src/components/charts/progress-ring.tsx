"use client";

import * as React from "react";
import { cn, clamp } from "@/lib/utils";

export interface ProgressRingProps {
  value: number;
  goal: number;
  size?: number;
  thickness?: number;
  /** CSS colour for the fill. The track is derived from it automatically. */
  color?: string;
  /** Ring content — usually a value and a unit. */
  children?: React.ReactNode;
  label?: string;
  className?: string;
}

/**
 * A meter, not a chart: one value against one goal.
 *
 * The track is a low-opacity step of the *fill's own* hue rather than a neutral
 * grey, so the whole ring reads as one state at a glance — the Apple Health
 * detail that makes rings look considered rather than bolted on.
 *
 * Overshoot is shown rather than clamped: going past the goal is meaningful for
 * calories (you overate) and for water (fine), so the ring keeps sweeping into a
 * second lap at reduced opacity instead of silently pinning at 100%.
 */
export function ProgressRing({
  value,
  goal,
  size = 120,
  thickness = 10,
  color = "var(--primary)",
  children,
  label,
  className,
}: ProgressRingProps) {
  const pct = goal > 0 ? value / goal : 0;
  const firstLap = clamp(pct, 0, 1);
  const secondLap = clamp(pct - 1, 0, 1);

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="meter"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(goal)}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          opacity={0.14}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - firstLap)}
          className="transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        {secondLap > 0 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - secondLap)}
            opacity={0.55}
            className="transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
