"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import { fromDateKey } from "@/lib/dates";

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Upserts a single field on the day log without clobbering the others. */
async function upsertDailyLog(
  userId: string,
  dateKey: string,
  data: Partial<{
    waterMl: number;
    steps: number;
    caloriesBurned: number;
    weightKg: number;
    trained: boolean;
    note: string;
  }>,
) {
  const date = fromDateKey(dateKey);
  await db.dailyLog.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, ...data },
    update: data,
  });
}

export async function logWater(dateKey: string, waterMl: number) {
  const user = await requireUser();
  const parsed = z
    .object({ dateKey: dateKeySchema, waterMl: z.number().min(0).max(20000) })
    .safeParse({ dateKey, waterMl });
  if (!parsed.success) return { error: "Invalid amount." };

  await upsertDailyLog(user.id, parsed.data.dateKey, { waterMl: Math.round(parsed.data.waterMl) });
  revalidatePath("/today");
  return { ok: true };
}

export async function logActivity(input: {
  dateKey: string;
  steps?: number;
  caloriesBurned?: number;
  trained?: boolean;
}) {
  const user = await requireUser();
  const parsed = z
    .object({
      dateKey: dateKeySchema,
      steps: z.number().min(0).max(200000).optional(),
      caloriesBurned: z.number().min(0).max(10000).optional(),
      trained: z.boolean().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "Check those numbers." };

  const { dateKey, ...rest } = parsed.data;
  await upsertDailyLog(user.id, dateKey, rest);
  revalidatePath("/today");
  return { ok: true };
}
