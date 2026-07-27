import { cn } from "@/lib/utils";

/**
 * A 12-ish point trend for stat tiles. No axes, no hover — it exists to give a
 * number a direction, and the detail lives in the full chart it links to.
 */
export function Sparkline({
  values,
  color = "var(--primary)",
  className,
  height = 28,
}: {
  values: number[];
  color?: string;
  className?: string;
  height?: number;
}) {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) {
    return <div className={cn("w-full", className)} style={{ height }} />;
  }

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const W = 100;
  const H = 30;

  const path = clean
    .map((v, i) => {
      const x = (i / (clean.length - 1)) * W;
      const y = 3 + (1 - (v - min) / span) * (H - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  const lastValue = clean[clean.length - 1]!;
  const lastX = W;
  const lastY = 3 + (1 - (lastValue - min) / span) * (H - 6);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn("w-full", className)}
      style={{ height }}
      aria-hidden
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={0.55}
      />
      <circle
        cx={lastX}
        cy={lastY}
        r="2.5"
        fill={color}
        stroke="var(--card)"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
