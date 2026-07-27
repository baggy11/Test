import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Rounds to a sensible number of decimals for display without trailing zeros. */
export function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Formats a quantity the way a cook writes it: whole numbers stay whole,
 * awkward decimals become halves and quarters, tiny amounts keep a decimal.
 * "0.5 tsp" reads better than "0.50 tsp", and "1½ cups" better than "1.5 cups".
 */
export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (value === 0) return "0";

  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);

  if (rounded < 10) {
    const whole = Math.floor(rounded);
    const frac = rounded - whole;
    const vulgar: Array<[number, string]> = [
      [0.25, "¼"],
      [0.33, "⅓"],
      [0.5, "½"],
      [0.66, "⅔"],
      [0.75, "¾"],
    ];
    for (const [decimal, glyph] of vulgar) {
      if (Math.abs(frac - decimal) < 0.04) {
        return whole > 0 ? `${whole}${glyph}` : glyph;
      }
    }
  }

  return String(Math.round(rounded * 10) / 10);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

export function formatKcal(value: number): string {
  return `${Math.round(value).toLocaleString()}`;
}

export function formatGrams(value: number): string {
  return value >= 100 ? String(Math.round(value)) : String(round(value, 1));
}

export function formatCurrency(value: number, currency = "EUR", locale = "en-IE"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Stable hash → index. Used to pick a deterministic accent for a recipe so the
 * same recipe always gets the same placeholder gradient across sessions and
 * across server/client renders.
 */
export function stableIndex(seed: string, buckets: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % buckets;
}

export function pluralise(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

/** Human relative time without pulling in a formatter dependency for one string. */
export function relativeTime(date: Date | string): string {
  const then = typeof date === "string" ? new Date(date) : date;
  const diffMs = Date.now() - then.getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
  return `${Math.floor(diffDays / 365)} years ago`;
}
