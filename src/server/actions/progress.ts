"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { fromDateKey, todayPlanDate } from "@/lib/dates";

const measurementSchema = z.object({
  takenAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  weightKg: z.number().min(20).max(400).optional(),
  bodyFatPct: z.number().min(3).max(60).optional(),
  chestCm: z.number().min(40).max(200).optional(),
  waistCm: z.number().min(40).max(200).optional(),
  hipsCm: z.number().min(40).max(200).optional(),
  leftArmCm: z.number().min(15).max(80).optional(),
  rightArmCm: z.number().min(15).max(80).optional(),
  thighCm: z.number().min(25).max(120).optional(),
  neckCm: z.number().min(20).max(70).optional(),
  shoulderCm: z.number().min(60).max(200).optional(),
  note: z.string().trim().max(300).optional(),
});

export type MeasurementInput = z.input<typeof measurementSchema>;

/**
 * Records a body measurement.
 *
 * Upserted on (user, date) so re-weighing yourself an hour later corrects the
 * day rather than creating a second point — a chart with two Tuesdays is worse
 * than one that lets you fix a typo.
 */
export async function saveMeasurement(input: MeasurementInput) {
  const user = await requireUser();

  const parsed = measurementSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Some of those numbers look out of range — check and try again." };
  }

  const { takenAt, ...fields } = parsed.data;
  const date = takenAt ? fromDateKey(takenAt) : todayPlanDate();

  // Strip undefined so an update doesn't null out fields the form didn't touch.
  const data = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );

  if (Object.keys(data).length === 0) {
    return { error: "Nothing to save — fill in at least one measurement." };
  }

  await db.bodyMeasurement.upsert({
    where: { userId_takenAt: { userId: user.id, takenAt: date } },
    create: { userId: user.id, takenAt: date, ...data },
    update: data,
  });

  // Body fat feeds the BMR formula choice, so keep the profile in step.
  if (parsed.data.bodyFatPct !== undefined) {
    await db.profile.update({
      where: { userId: user.id },
      data: { currentBodyFatPct: parsed.data.bodyFatPct },
    });
  }

  revalidatePath("/progress");
  revalidatePath("/today");
  revalidatePath("/coach");
  return { ok: true };
}

export async function deleteMeasurement(id: string) {
  const user = await requireUser();
  await db.bodyMeasurement.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/progress");
  return { ok: true };
}

const photoSchema = z.object({
  url: z.string().url().max(2000),
  pose: z.enum(["FRONT", "SIDE", "BACK"]).default("FRONT"),
  takenAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  weightKg: z.number().min(20).max(400).optional(),
  note: z.string().trim().max(300).optional(),
});

export async function saveProgressPhoto(input: z.input<typeof photoSchema>) {
  const user = await requireUser();
  const parsed = photoSchema.safeParse(input);
  if (!parsed.success) return { error: "That image couldn't be saved." };

  await db.progressPhoto.create({
    data: {
      userId: user.id,
      url: parsed.data.url,
      pose: parsed.data.pose,
      takenAt: parsed.data.takenAt ? fromDateKey(parsed.data.takenAt) : todayPlanDate(),
      weightKg: parsed.data.weightKg ?? null,
      note: parsed.data.note ?? null,
    },
  });

  revalidatePath("/progress");
  return { ok: true };
}

export async function deleteProgressPhoto(id: string) {
  const user = await requireUser();
  await db.progressPhoto.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/progress");
  return { ok: true };
}
