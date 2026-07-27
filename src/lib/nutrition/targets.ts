/**
 * Turning a body and a goal into daily macro targets.
 *
 * The design principle: produce *recommendations with a stated rationale*, never
 * a locked contract. Every number here is overridable in the UI, and the
 * rationale is stored alongside the target so the coach view can explain itself
 * months later without re-deriving from a profile that has since moved.
 */

import { calculateBmr, calculateTdee, type ActivityLevel, type Sex } from "./energy";
import { clamp } from "@/lib/utils";

export type GoalType = "CUT" | "RECOMP" | "MAINTAIN" | "LEAN_BULK";

export interface GoalMeta {
  key: GoalType;
  title: string;
  detail: string;
  /** Fraction applied to TDEE. Negative is a deficit. */
  calorieAdjustment: number;
}

export const GOALS: Record<GoalType, GoalMeta> = {
  CUT: {
    key: "CUT",
    title: "Lean cut",
    detail: "Lose fat at a steady pace while training hard",
    calorieAdjustment: -0.18,
  },
  RECOMP: {
    key: "RECOMP",
    title: "Recomposition",
    detail: "Lose fat and build muscle at the same time",
    calorieAdjustment: -0.08,
  },
  MAINTAIN: {
    key: "MAINTAIN",
    title: "Maintain",
    detail: "Hold your weight and keep training",
    calorieAdjustment: 0,
  },
  LEAN_BULK: {
    key: "LEAN_BULK",
    title: "Lean bulk",
    detail: "Add size with minimal fat gain",
    calorieAdjustment: 0.1,
  },
};

export interface TargetInput {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  goal: GoalType;
  bodyFatPct?: number | null;
  /** Overrides the goal's default adjustment, as a fraction of TDEE. */
  calorieAdjustmentOverride?: number;
  /** Grams of protein per kg of bodyweight. Defaults to the training-hard figure. */
  proteinPerKg?: number;
}

export interface MacroTargets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface TargetResult extends MacroTargets {
  bmr: number;
  tdee: number;
  formula: "katch-mcardle" | "mifflin-st-jeor";
  leanMassKg?: number;
  goal: GoalType;
  /** Human-readable explanation, surfaced in the coach view. */
  rationale: string[];
  /** Set when a guardrail changed a number the inputs implied. */
  warnings: string[];
}

/**
 * Protein: 2.2 g/kg bodyweight while training daily in a deficit.
 *
 * This sits above the 1.6 g/kg where muscle-retention benefits plateau in most
 * of the literature, deliberately: the cost of overshooting protein is nil, and
 * the cost of undershooting during a cut is the muscle the user is training to
 * keep. Above ~25% body fat we switch to lean mass as the basis, because scaling
 * protein off total weight over-prescribes when a lot of that weight is fat.
 */
const DEFAULT_PROTEIN_PER_KG = 2.2;
const MIN_PROTEIN_PER_KG = 1.6;
const MAX_PROTEIN_PER_KG = 3.0;

/** Below ~0.6 g/kg fat intake, hormonal markers suffer. 0.8 is a safe floor. */
const MIN_FAT_PER_KG = 0.8;
const DEFAULT_FAT_ENERGY_SHARE = 0.27;

export function calculateTargets(input: TargetInput): TargetResult {
  const {
    weightKg,
    heightCm,
    age,
    sex,
    activityLevel,
    goal,
    bodyFatPct,
    calorieAdjustmentOverride,
    proteinPerKg,
  } = input;

  const rationale: string[] = [];
  const warnings: string[] = [];

  const { bmr, formula, leanMassKg } = calculateBmr({
    weightKg,
    heightCm,
    age,
    sex,
    bodyFatPct,
  });

  rationale.push(
    formula === "katch-mcardle"
      ? `Resting burn estimated with Katch-McArdle from ${leanMassKg!.toFixed(1)} kg of lean mass — more accurate than height-and-weight formulas now that your body fat is known.`
      : "Resting burn estimated with Mifflin-St Jeor. Add a body-fat measurement and this switches to Katch-McArdle, which is more accurate.",
  );

  const tdee = calculateTdee(bmr, activityLevel);
  rationale.push(
    `Daily burn of about ${Math.round(tdee)} kcal, including training and steps.`,
  );

  const adjustment = calorieAdjustmentOverride ?? GOALS[goal].calorieAdjustment;
  let calories = tdee * (1 + adjustment);

  if (adjustment < 0) {
    rationale.push(
      `${GOALS[goal].title}: a ${Math.abs(Math.round(adjustment * 100))}% deficit, which is aggressive enough to see progress and gentle enough to keep lifting well.`,
    );
  } else if (adjustment > 0) {
    rationale.push(
      `${GOALS[goal].title}: a ${Math.round(adjustment * 100)}% surplus — enough to build, small enough to stay lean.`,
    );
  } else {
    rationale.push("Maintenance: calories matched to your daily burn.");
  }

  // Guardrail: never prescribe below BMR. A deficit taken out of resting
  // metabolism is where muscle loss and adherence collapse both come from.
  if (calories < bmr) {
    warnings.push(
      `That deficit would put you below your resting burn of ${Math.round(bmr)} kcal. Raised to your resting burn — take the rest of the deficit from activity instead.`,
    );
    calories = bmr;
  }

  // --- Protein -------------------------------------------------------------
  const highBodyFat = bodyFatPct != null && bodyFatPct > 25;
  const proteinBasisKg = highBodyFat && leanMassKg ? leanMassKg / 0.85 : weightKg;
  const perKg = clamp(
    proteinPerKg ?? DEFAULT_PROTEIN_PER_KG,
    MIN_PROTEIN_PER_KG,
    MAX_PROTEIN_PER_KG,
  );
  let proteinG = proteinBasisKg * perKg;

  rationale.push(
    highBodyFat
      ? `Protein at ${perKg} g per kg of adjusted bodyweight, scaled off lean mass so it isn't inflated by fat mass.`
      : `Protein at ${perKg} g/kg — ${Math.round(proteinG)} g a day to hold onto muscle while the deficit does its work.`,
  );

  // --- Fat -----------------------------------------------------------------
  const fatFloorG = weightKg * MIN_FAT_PER_KG;
  let fatG = (calories * DEFAULT_FAT_ENERGY_SHARE) / 9;
  if (fatG < fatFloorG) {
    fatG = fatFloorG;
    rationale.push(
      `Fat held at the ${MIN_FAT_PER_KG} g/kg floor (${Math.round(fatG)} g) for hormonal health.`,
    );
  } else {
    rationale.push(
      `Fat at about ${Math.round(DEFAULT_FAT_ENERGY_SHARE * 100)}% of calories — ${Math.round(fatG)} g.`,
    );
  }

  // --- Carbs get the remainder --------------------------------------------
  let carbsG = (calories - proteinG * 4 - fatG * 9) / 4;

  if (carbsG < 50) {
    // Rather than prescribe a near-zero carb day to someone lifting daily,
    // shave protein back toward the evidence-backed floor and re-derive.
    const minProteinG = proteinBasisKg * MIN_PROTEIN_PER_KG;
    const reclaimed = Math.max(0, proteinG - minProteinG);
    proteinG -= reclaimed;
    carbsG = (calories - proteinG * 4 - fatG * 9) / 4;

    if (carbsG < 50) {
      carbsG = 50;
      warnings.push(
        "These targets are tight. Carbs are pinned at 50 g so training quality holds — consider a smaller deficit.",
      );
    } else {
      warnings.push(
        `Protein trimmed to ${Math.round(proteinG)} g to leave enough carbs to train on.`,
      );
    }
  }

  rationale.push(
    `Carbs take the remainder — ${Math.round(carbsG)} g — because daily lifting runs on glycogen.`,
  );

  // --- Fibre ---------------------------------------------------------------
  // 14 g per 1,000 kcal is the standard recommendation. Capped at 45 g because
  // more than that is unpleasant in practice and hurts adherence.
  const fiberG = clamp((calories / 1000) * 14, 25, 45);

  return {
    calories: Math.round(calories),
    proteinG: Math.round(proteinG),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
    fiberG: Math.round(fiberG),
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    formula,
    leanMassKg: leanMassKg ? Math.round(leanMassKg * 10) / 10 : undefined,
    goal,
    rationale,
    warnings,
  };
}

/**
 * Projects how long a goal will take at the prescribed deficit or surplus.
 *
 * Uses 7,700 kcal per kg of body mass. Returned as a *range*, because presenting
 * a single date implies a precision that energy-balance maths does not have.
 */
export function projectGoal({
  currentWeightKg,
  targetWeightKg,
  dailyCalories,
  tdee,
}: {
  currentWeightKg: number;
  targetWeightKg: number;
  dailyCalories: number;
  tdee: number;
}): { weeks: [number, number] | null; weeklyChangeKg: number } {
  const dailyDelta = dailyCalories - tdee;
  const weeklyChangeKg = (dailyDelta * 7) / 7700;

  const remainingKg = targetWeightKg - currentWeightKg;
  if (weeklyChangeKg === 0 || Math.sign(weeklyChangeKg) !== Math.sign(remainingKg)) {
    return { weeks: null, weeklyChangeKg };
  }

  const weeks = Math.abs(remainingKg / weeklyChangeKg);
  // ±20% band — real-world adherence and water weight make anything tighter fiction.
  return {
    weeks: [Math.floor(weeks * 0.85), Math.ceil(weeks * 1.25)],
    weeklyChangeKg,
  };
}
