"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface LinePoint {
  label: string;
  value: number | null;
  /** Optional secondary value shown in the tooltip only (e.g. a target). */
  meta?: string;
}

export interface LineChartProps {
  data: LinePoint[];
  height?: number;
  color?: string;
  /** Draws a dashed goal line — the one dashed stroke permitted, because it is
   *  reference, not data. */
  goal?: number;
  goalLabel?: string;
  /**
   * Serializable format spec rather than a formatter function.
   *
   * This chart is a Client Component and its main caller (the progress page) is
   * a Server Component — React cannot serialize a function across that boundary.
   * A `{ unit, decimals }` descriptor crosses it fine and covers every case this
   * chart actually needs.
   */
  format?: { unit?: string; decimals?: number };
  /** Pads the domain so a flat series doesn't render as a line at the very edge. */
  yPadding?: number;
  className?: string;
  ariaLabel?: string;
}

/**
 * Trend line with a crosshair + tooltip.
 *
 * Hand-rolled rather than pulled from a charting library: the chart vocabulary
 * here is small (line, column, ring, sparkline) and a library would cost ~50 kB
 * to render four shapes, while making the mark specs — 2px strokes, 8px markers,
 * surface rings — harder to hit exactly than just drawing them.
 *
 * Nulls break the path instead of interpolating across them. A weight chart with
 * a gap should show a gap; joining across missing days invents measurements.
 */
export function LineChart({
  data,
  height = 180,
  color = "var(--primary)",
  goal,
  goalLabel,
  format,
  yPadding = 0.12,
  className,
  ariaLabel,
}: LineChartProps) {
  const [hoverIndex, setHoverIndex] = React.useState<number | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);

  const formatValue = React.useCallback(
    (value: number) => {
      const text = value.toFixed(format?.decimals ?? 0);
      return format?.unit ? `${text} ${format.unit}` : text;
    },
    [format?.decimals, format?.unit],
  );

  const W = 100;
  const H = 100;
  const padY = 8;

  const { points, min, max } = React.useMemo(() => {
    const values = data.map((d) => d.value).filter((v): v is number => v !== null);
    const candidates = goal !== undefined ? [...values, goal] : values;
    if (candidates.length === 0) return { points: [], min: 0, max: 1 };

    let lo = Math.min(...candidates);
    let hi = Math.max(...candidates);
    const span = hi - lo || Math.abs(hi) * 0.1 || 1;
    lo -= span * yPadding;
    hi += span * yPadding;

    const toX = (i: number) => (data.length <= 1 ? W / 2 : (i / (data.length - 1)) * W);
    const toY = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (H - padY * 2);

    return {
      points: data.map((d, i) => ({
        x: toX(i),
        y: d.value === null ? null : toY(d.value),
        datum: d,
        index: i,
      })),
      min: lo,
      max: hi,
    };
  }, [data, goal, yPadding]);

  const goalY = React.useMemo(() => {
    if (goal === undefined || max === min) return null;
    return padY + (1 - (goal - min) / (max - min)) * (H - padY * 2);
  }, [goal, min, max]);

  // Build path segments, breaking at nulls.
  const segments = React.useMemo(() => {
    const out: string[] = [];
    let current: string[] = [];
    for (const p of points) {
      if (p.y === null) {
        if (current.length > 1) out.push(current.join(" "));
        current = [];
        continue;
      }
      current.push(`${current.length === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`);
    }
    if (current.length > 1) out.push(current.join(" "));
    return out;
  }, [points]);

  const areaPath = React.useMemo(() => {
    const solid = points.filter((p): p is typeof p & { y: number } => p.y !== null);
    if (solid.length < 2) return null;
    const first = solid[0]!;
    const last = solid[solid.length - 1]!;
    const line = solid
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
      .join(" ");
    return `${line} L${last.x.toFixed(2)},${H} L${first.x.toFixed(2)},${H} Z`;
  }, [points]);

  const handleMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const idx = Math.round(ratio * (data.length - 1));
    setHoverIndex(Math.max(0, Math.min(data.length - 1, idx)));
  };

  const hovered = hoverIndex !== null ? points[hoverIndex] : undefined;
  const lastSolid = [...points].reverse().find((p) => p.y !== null);

  return (
    <div className={cn("relative w-full", className)} style={{ height }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="size-full touch-none"
        onPointerMove={handleMove}
        onPointerLeave={() => setHoverIndex(null)}
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id="line-wash" x1="0" y1="0" x2="0" y2="1">
            {/* ~10% wash. A saturated block would compete with the line itself. */}
            <stop offset="0%" stopColor={color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {goalY !== null && (
          <line
            x1="0"
            y1={goalY}
            x2={W}
            y2={goalY}
            stroke="var(--border-strong)"
            strokeWidth="0.5"
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {areaPath && <path d={areaPath} fill="url(#line-wash)" />}

        {segments.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {hovered?.y !== null && hovered !== undefined && (
          <line
            x1={hovered.x}
            y1="0"
            x2={hovered.x}
            y2={H}
            stroke="var(--border-strong)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* End marker: r≥4 with a 2px surface ring so it stays legible where it
            crosses the goal line. */}
        {lastSolid?.y !== null && lastSolid !== undefined && (
          <circle
            cx={lastSolid.x}
            cy={lastSolid.y}
            r="4"
            fill={color}
            stroke="var(--card)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            style={{ transformBox: "fill-box" }}
          />
        )}

        {hovered?.y !== null && hovered !== undefined && (
          <circle
            cx={hovered.x}
            cy={hovered.y}
            r="4.5"
            fill={color}
            stroke="var(--card)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {hovered && hovered.datum.value !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-foreground px-2 py-1 text-[11px] font-medium text-background shadow-elevation-medium"
          style={{
            left: `${hovered.x}%`,
            top: `${(hovered.y! / H) * 100}%`,
            marginTop: -10,
          }}
        >
          <span className="tabular">{formatValue(hovered.datum.value)}</span>
          <span className="ml-1.5 opacity-60">{hovered.datum.label}</span>
        </div>
      )}

      {goalLabel && goalY !== null && (
        <span
          className="pointer-events-none absolute right-0 -translate-y-1/2 text-[10px] font-medium text-subtle-foreground"
          style={{ top: `${(goalY / H) * 100}%` }}
        >
          {goalLabel}
        </span>
      )}
    </div>
  );
}
