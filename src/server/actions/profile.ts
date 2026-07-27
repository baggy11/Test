"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { calculateTargets } from "@/lib/nutrition/targets";
import { todayPlanDate } from "@/lib/dates";

const profileSchema = z.object({
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(30).max(300),
  birthYear: z.number().int().min(1920).max(new Date().getFullYear() - 12),
  sex: z.enum(["MALE", "FEMALE"]),
  activityLevel: z.enum(["SEDENTARY", "LIGHT", "MODERATE", "HIGH", "ATHLETE"]),
  goal: z.enum(["CUT", "RECOMP", "MAINTAIN", "LEAN_BULK"]),
  bodyFatPct: z.number().min(3).max(60).optional(),
  targetWeightKg: z.number().min(30).max(300).optional(),
  targetBodyFatPct: z.number().min(3).max(60).optional(),
  stepGoal: z.number().int().min(1000).max(50000).optional(),
  waterGoalMl: z.number().int().min(500).max(10000).optional(),
  focusAreas: z.array(z.string().trim().max(40)).max(8).optional(),
  dislikedIngredients: z.array(z.string().trim().max(40)).max(30).optional(),
  allowedExceptions: z.array(z.string().trim().max(40)).max(10).optional(),
  lovedIngredients: z.array(z.string().trim().max(40)).max(30).optional(),
  preferredCuisines: z.array(z.string().trim().max(40)).max(15).optional(),
  preferredEquipment: z.array(z.string().trim().max(40)).max(10).optional(),
});

export type ProfileInput = z.input<typeof profileSchema>;

/**
 * Writes the profile and derives a fresh nutrition target.
 *
 * The target is written as a **new dated row**, superseding the previous one
 * rather than updating it. That is what keeps historical charts honest — a
 * chart of "calories vs target" in March must show March's target, not the one
 * set in July.
 */
export async function saveProfile(input: ProfileInput, options?: { completeOnboarding?: boolean }) {
  const user = await requireUser();

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Some of those values look off." };
  }

  const p = parsed.data;
  const age = new Date().getFullYear() - p.birthYear;

  const profileData = {
    heightCm: p.heightCm,
    sex: p.sex,
    birthYear: p.birthYear,
    activityLevel: p.activityLevel,
    goal: p.goal,
    startWeightKg: p.weightKg,
    targetWeightKg: p.targetWeightKg ?? null,
    targetBodyFatPct: p.targetBodyFatPct ?? null,
    currentBodyFatPct: p.bodyFatPct ?? null,
    stepGoal: p.stepGoal ?? 10000,
    waterGoalMl: p.waterGoalMl ?? 3000,
    focusAreas: p.focusAreas ?? [],
    dislikedIngredients: p.dislikedIngredients ?? [],
    allowedExceptions: p.allowedExceptions ?? [],
    lovedIngredients: p.lovedIngredients ?? [],
    preferredCuisines: p.preferredCuisines ?? [],
    preferredEquipment: p.preferredEquipment ?? [],
    ...(options?.completeOnboarding ? { onboardedAt: new Date() } : {}),
  };

  await db.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...profileData },
    update: profileData,
  });

  const targets = calculateTargets({
    weightKg: p.weightKg,
    heightCm: p.heightCm,
    age,
    sex: p.sex,
    activityLevel: p.activityLevel,
    goal: p.goal,
    bodyFatPct: p.bodyFatPct,
  });

  await applyTargets(user.id, targets, p.goal);

  // Seed a first measurement so the progress charts aren't empty on day one.
  const today = todayPlanDate();
  await db.bodyMeasurement.upsert({
    where: { userId_takenAt: { userId: user.id, takenAt: today } },
    create: {
      userId: user.id,
      takenAt: today,
      weightKg: p.weightKg,
      bodyFatPct: p.bodyFatPct ?? null,
    },
    update: { weightKg: p.weightKg, ...(p.bodyFatPct ? { bodyFatPct: p.bodyFatPct } : {}) },
  });

  revalidatePath("/coach");
  revalidatePath("/today");

  if (options?.completeOnboarding) redirect("/today");
  return { ok: true, targets };
}

const overrideSchema = z.object({
  calories: z.number().int().min(800).max(6000),
  proteinG: z.number().int().min(30).max(400),
  carbsG: z.number().int().min(20).max(800),
  fatG: z.number().int().min(20).max(300),
  fiberG: z.number().int().min(10).max(80),
  strategy: z.enum(["CUT", "RECOMP", "MAINTAIN", "LEAN_BULK"]),
});

/** Manual override — the calculator recommends, the user decides. */
export async function saveTargetOverride(input: z.input<typeof overrideSchema>) {
  const user = await requireUser();
  const parsed = overrideSchema.safeParse(input);
  if (!parsed.success) return { error: "Those numbers are outside a sensible range." };

  await applyTargets(
    user.id,
    { ...parsed.data, rationale: ["Set manually."] },
    parsed.data.strategy,
  );

  revalidatePath("/coach");
  revalidatePath("/today");
  return { ok: true };
}

async function applyTargets(
  userId: string,
  targets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    rationale: string[];
    bmr?: number;
    tdee?: number;
  },
  strategy: "CUT" | "RECOMP" | "MAINTAIN" | "LEAN_BULK",
) {
  const from = todayPlanDate();

  // Close off the previous target rather than deleting it.
  await db.nutritionTarget.updateMany({
    where: { userId, effectiveTo: null, effectiveFrom: { lt: from } },
    data: { effectiveTo: from },
  });

  // Setting targets twice on the same day replaces that day's row instead of
  // stacking two rows with the same start date.
  await db.nutritionTarget.deleteMany({ where: { userId, effectiveFrom: from } });

  await db.nutritionTarget.create({
    data: {
      userId,
      effectiveFrom: from,
      strategy,
      calories: targets.calories,
      proteinG: targets.proteinG,
      carbsG: targets.carbsG,
      fatG: targets.fatG,
      fiberG: targets.fiberG,
      rationale: {
        rationale: targets.rationale,
        bmr: targets.bmr ?? null,
        tdee: targets.tdee ?? null,
      },
    },
  });
}
