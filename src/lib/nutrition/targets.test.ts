import { describe, expect, it } from "vitest";
import { calculateBmr, calculateTdee, katchMcArdle, mifflinStJeor } from "./energy";
import { calculateTargets, projectGoal } from "./targets";
import { kcalFromMacros } from "./macros";

/** The profile the app ships configured for. Used as the realistic case. */
const PROFILE = {
  weightKg: 71.5,
  heightCm: 177,
  age: 30,
  sex: "MALE" as const,
  activityLevel: "HIGH" as const,
  bodyFatPct: 16,
};

describe("BMR formulas", () => {
  it("computes Mifflin-St Jeor for a male", () => {
    // 10(71.5) + 6.25(177) - 5(30) + 5 = 715 + 1106.25 - 150 + 5
    expect(mifflinStJeor({ ...PROFILE, bodyFatPct: null })).toBeCloseTo(1676.25, 2);
  });

  it("computes Mifflin-St Jeor for a female", () => {
    expect(mifflinStJeor({ ...PROFILE, sex: "FEMALE", bodyFatPct: null })).toBeCloseTo(1510.25, 2);
  });

  it("computes Katch-McArdle from lean mass", () => {
    // Lean mass = 71.5 * 0.84 = 60.06; 370 + 21.6 * 60.06
    expect(katchMcArdle(71.5, 16)).toBeCloseTo(1667.3, 1);
  });

  it("prefers Katch-McArdle when body fat is known", () => {
    const result = calculateBmr(PROFILE);
    expect(result.formula).toBe("katch-mcardle");
    expect(result.leanMassKg).toBeCloseTo(60.06, 2);
  });

  it("falls back to Mifflin-St Jeor without body fat", () => {
    expect(calculateBmr({ ...PROFILE, bodyFatPct: null }).formula).toBe("mifflin-st-jeor");
  });

  it("rejects an implausible body fat rather than trusting it", () => {
    // 0.16 is a decimal fraction typed where a percentage was expected. Using it
    // would give a confidently wrong BMR, so we fall back instead.
    expect(calculateBmr({ ...PROFILE, bodyFatPct: 0.16 }).formula).toBe("mifflin-st-jeor");
    expect(calculateBmr({ ...PROFILE, bodyFatPct: 95 }).formula).toBe("mifflin-st-jeor");
  });
});

describe("TDEE", () => {
  it("applies the activity multiplier", () => {
    expect(calculateTdee(1667.3, "HIGH")).toBeCloseTo(1667.3 * 1.725, 2);
    expect(calculateTdee(1667.3, "SEDENTARY")).toBeCloseTo(1667.3 * 1.2, 2);
  });
});

describe("macro targets", () => {
  it("produces a coherent cut for the shipped profile", () => {
    const t = calculateTargets({ ...PROFILE, goal: "CUT" });

    expect(t.formula).toBe("katch-mcardle");
    // ~2876 TDEE, 18% deficit → ~2358
    expect(t.calories).toBeGreaterThan(2200);
    expect(t.calories).toBeLessThan(2500);
    // 2.2 g/kg of 71.5 kg
    expect(t.proteinG).toBe(Math.round(71.5 * 2.2));
    expect(t.warnings).toHaveLength(0);
  });

  it("keeps macros consistent with the calorie target", () => {
    for (const goal of ["CUT", "RECOMP", "MAINTAIN", "LEAN_BULK"] as const) {
      const t = calculateTargets({ ...PROFILE, goal });
      const implied = kcalFromMacros(t);
      // Rounding each macro to a whole gram can move the total a few kcal; more
      // drift than that means the split is not actually adding up.
      expect(Math.abs(implied - t.calories)).toBeLessThanOrEqual(12);
    }
  });

  it("orders the goals by calories", () => {
    const cut = calculateTargets({ ...PROFILE, goal: "CUT" });
    const recomp = calculateTargets({ ...PROFILE, goal: "RECOMP" });
    const maintain = calculateTargets({ ...PROFILE, goal: "MAINTAIN" });
    const bulk = calculateTargets({ ...PROFILE, goal: "LEAN_BULK" });

    expect(cut.calories).toBeLessThan(recomp.calories);
    expect(recomp.calories).toBeLessThan(maintain.calories);
    expect(maintain.calories).toBeLessThan(bulk.calories);
  });

  it("holds protein steady across goals — it is the constant, not the lever", () => {
    const cut = calculateTargets({ ...PROFILE, goal: "CUT" });
    const bulk = calculateTargets({ ...PROFILE, goal: "LEAN_BULK" });
    expect(cut.proteinG).toBe(bulk.proteinG);
    // Carbs are what actually move between phases.
    expect(bulk.carbsG).toBeGreaterThan(cut.carbsG);
  });

  it("never prescribes below resting burn", () => {
    const t = calculateTargets({
      ...PROFILE,
      goal: "CUT",
      calorieAdjustmentOverride: -0.75,
    });
    expect(t.calories).toBeGreaterThanOrEqual(t.bmr);
    expect(t.warnings.join(" ")).toMatch(/resting burn/i);
  });

  it("respects the fat floor when calories are low", () => {
    const t = calculateTargets({
      ...PROFILE,
      weightKg: 60,
      goal: "CUT",
      calorieAdjustmentOverride: -0.35,
    });
    expect(t.fatG).toBeGreaterThanOrEqual(Math.round(60 * 0.8) - 1);
  });

  it("keeps carbs trainable, trimming protein before starving them", () => {
    const t = calculateTargets({
      ...PROFILE,
      goal: "CUT",
      calorieAdjustmentOverride: -0.4,
      proteinPerKg: 3.0,
    });
    expect(t.carbsG).toBeGreaterThanOrEqual(50);
  });

  it("clamps protein to a sane range", () => {
    const tooHigh = calculateTargets({ ...PROFILE, goal: "MAINTAIN", proteinPerKg: 12 });
    const tooLow = calculateTargets({ ...PROFILE, goal: "MAINTAIN", proteinPerKg: 0.1 });
    expect(tooHigh.proteinG).toBeLessThanOrEqual(Math.round(71.5 * 3.0));
    expect(tooLow.proteinG).toBeGreaterThanOrEqual(Math.round(71.5 * 1.6));
  });

  it("scales protein off lean mass at high body fat", () => {
    const lean = calculateTargets({ ...PROFILE, bodyFatPct: 12, goal: "CUT" });
    const heavy = calculateTargets({
      ...PROFILE,
      weightKg: 110,
      bodyFatPct: 35,
      goal: "CUT",
    });
    // Without the lean-mass basis this would prescribe 242 g of protein.
    expect(heavy.proteinG).toBeLessThan(110 * 2.2);
    expect(lean.proteinG).toBe(Math.round(71.5 * 2.2));
  });

  it("always returns a fibre target in the recommended band", () => {
    const t = calculateTargets({ ...PROFILE, goal: "CUT" });
    expect(t.fiberG).toBeGreaterThanOrEqual(25);
    expect(t.fiberG).toBeLessThanOrEqual(45);
  });
});

describe("goal projection", () => {
  it("estimates a range for a deficit", () => {
    const p = projectGoal({
      currentWeightKg: 71.5,
      targetWeightKg: 67,
      dailyCalories: 2350,
      tdee: 2876,
    });
    expect(p.weeklyChangeKg).toBeLessThan(0);
    expect(p.weeks).not.toBeNull();
    const [lo, hi] = p.weeks!;
    expect(lo).toBeLessThan(hi);
    expect(lo).toBeGreaterThan(0);
  });

  it("returns no estimate when the calories move away from the goal", () => {
    // Eating in a surplus while trying to lose weight never converges.
    const p = projectGoal({
      currentWeightKg: 71.5,
      targetWeightKg: 67,
      dailyCalories: 3200,
      tdee: 2876,
    });
    expect(p.weeks).toBeNull();
  });

  it("handles a lean bulk", () => {
    const p = projectGoal({
      currentWeightKg: 71.5,
      targetWeightKg: 75,
      dailyCalories: 3164,
      tdee: 2876,
    });
    expect(p.weeklyChangeKg).toBeGreaterThan(0);
    expect(p.weeks).not.toBeNull();
  });
});
