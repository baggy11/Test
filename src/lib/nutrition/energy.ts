/**
 * Energy expenditure.
 *
 * Pure functions — no Prisma, no React. Everything here is a deterministic
 * function of its inputs so it can be tested without a database, which matters
 * because a bug in this file silently corrupts every number in the product.
 */

export type Sex = "MALE" | "FEMALE";
export type ActivityLevel = "SEDENTARY" | "LIGHT" | "MODERATE" | "HIGH" | "ATHLETE";

/**
 * Harris-Benedict style activity multipliers.
 *
 * These describe *everything except deliberate exercise sessions is already
 * inside the multiplier* — they are not "how hard I train". The labels in the UI
 * say so explicitly, because the classic user error is picking ATHLETE for four
 * gym sessions a week and then wondering why a "deficit" produces no fat loss.
 */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  HIGH: 1.725,
  ATHLETE: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; detail: string }> = {
  SEDENTARY: { title: "Sedentary", detail: "Desk job, little walking, no training" },
  LIGHT: { title: "Lightly active", detail: "Light training 1–3 days, ~5,000 steps" },
  MODERATE: { title: "Moderately active", detail: "Training 3–5 days, ~7,500 steps" },
  HIGH: { title: "Very active", detail: "Training 6–7 days, 8,000–12,000 steps" },
  ATHLETE: { title: "Athlete", detail: "Twice-daily training or physical job" },
};

export interface BmrInput {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  /** 0–100. When present, Katch-McArdle is used instead of Mifflin-St Jeor. */
  bodyFatPct?: number | null;
}

export interface BmrResult {
  bmr: number;
  formula: "katch-mcardle" | "mifflin-st-jeor";
  leanMassKg?: number;
}

/**
 * Mifflin-St Jeor. The default because it needs only measurements everyone has.
 */
export function mifflinStJeor({ weightKg, heightCm, age, sex }: BmrInput): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "MALE" ? base + 5 : base - 161;
}

/**
 * Katch-McArdle. Predicts from lean mass, so it does not care about sex — which
 * is exactly why it is more accurate *when body fat is genuinely known*.
 */
export function katchMcArdle(weightKg: number, bodyFatPct: number): number {
  const leanMassKg = weightKg * (1 - bodyFatPct / 100);
  return 370 + 21.6 * leanMassKg;
}

/**
 * Picks the better formula for the data available.
 *
 * Katch-McArdle wins when body fat is known, but only within a plausible range:
 * a mistyped body fat (0.16 instead of 16) would otherwise produce a confidently
 * wrong BMR, and a silently wrong number is worse than a less precise one.
 */
export function calculateBmr(input: BmrInput): BmrResult {
  const { weightKg, bodyFatPct } = input;

  if (bodyFatPct != null && bodyFatPct >= 3 && bodyFatPct <= 60) {
    return {
      bmr: katchMcArdle(weightKg, bodyFatPct),
      formula: "katch-mcardle",
      leanMassKg: weightKg * (1 - bodyFatPct / 100),
    };
  }

  return { bmr: mifflinStJeor(input), formula: "mifflin-st-jeor" };
}

/** Total daily energy expenditure. */
export function calculateTdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_MULTIPLIERS[activity];
}

/**
 * Energy cost of steps beyond what the activity multiplier already assumes.
 *
 * Only used for the dashboard's "calories burned" readout, never for setting
 * targets — adding it to TDEE would double-count the walking that the activity
 * multiplier is already meant to cover.
 */
export function estimateStepBurn(steps: number, weightKg: number): number {
  // ~0.0005 kcal per step per kg is the commonly used rough figure.
  return steps * weightKg * 0.0005;
}
