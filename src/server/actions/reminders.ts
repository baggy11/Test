"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";

export async function toggleReminder(reminderId: string, enabled: boolean) {
  const user = await requireUser();
  await db.reminder.updateMany({
    where: { id: reminderId, userId: user.id },
    data: { enabled },
  });
  revalidatePath("/settings");
  return { ok: true };
}
