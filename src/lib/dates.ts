/**
 * Date helpers.
 *
 * Plan dates are stored at UTC midnight and treated as *calendar days*, not
 * instants. Mixing the two is the classic source of "my Monday meal shows on
 * Sunday" bugs for anyone west of Greenwich, so every conversion goes through
 * here rather than being done inline.
 */

export const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Normalises any date to UTC midnight of its *local* calendar day. */
export function toPlanDate(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

export function todayPlanDate(): Date {
  return toPlanDate(new Date());
}

/** Monday-start week containing the given date. */
export function startOfWeek(date: Date): Date {
  const plan = toPlanDate(date);
  const day = plan.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(plan, diff);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function weekDates(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

export function isToday(date: Date): boolean {
  return isSameDay(toPlanDate(date), todayPlanDate());
}

/** `2026-07-27` — the URL and map-key format. */
export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

export function formatDayLabel(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}

export function formatDayNumber(date: Date): string {
  return String(date.getUTCDate());
}

export function formatRange(start: Date, end: Date): string {
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const startLabel = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: sameMonth ? undefined : "short",
    timeZone: "UTC",
  });
  const endLabel = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: start.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : "numeric",
    timeZone: "UTC",
  });
  return `${startLabel} – ${endLabel}`;
}

export const MEAL_SLOTS = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"] as const;
export type MealSlotKey = (typeof MEAL_SLOTS)[number];

export const SLOT_LABELS: Record<MealSlotKey, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  DINNER: "Dinner",
  SNACK: "Snacks",
};
