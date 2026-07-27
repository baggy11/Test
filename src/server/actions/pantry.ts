"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/guards";
import type { Unit } from "@prisma/client";

const UNIT_VALUES = [
  "GRAM", "KILOGRAM", "MILLILITRE", "LITRE", "OUNCE", "POUND",
  "CUP", "TABLESPOON", "TEASPOON", "PIECE", "SLICE", "CLOVE",
  "PINCH", "CAN", "HANDFUL",
] as const;

export async function addPantryItem(input: {
  name: string;
  quantity: number;
  unit: string;
  location?: string;
}) {
  const user = await requireUser();

  const parsed = z
    .object({
      name: z.string().trim().min(1).max(80),
      quantity: z.number().min(0.01).max(100000),
      unit: z.enum(UNIT_VALUES),
      location: z.string().trim().max(40).optional(),
    })
    .safeParse(input);

  if (!parsed.success) return { error: "Check the name and quantity." };

  // Link to a canonical ingredient where we can — that is what lets the pantry
  // offset a shopping list rather than just being a note to self.
  const match = await db.ingredient.findFirst({
    where: {
      OR: [
        { name: { equals: parsed.data.name, mode: "insensitive" } },
        { aliases: { has: parsed.data.name.toLowerCase() } },
        { name: { contains: parsed.data.name, mode: "insensitive" } },
      ],
    },
  });

  await db.pantryItem.create({
    data: {
      userId: user.id,
      ingredientId: match?.id ?? null,
      name: match?.name ?? parsed.data.name,
      quantity: parsed.data.quantity,
      unit: parsed.data.unit as Unit,
      category: match?.category ?? "OTHER",
      location: parsed.data.location ?? null,
    },
  });

  revalidatePath("/pantry");
  return { ok: true, matched: Boolean(match) };
}

export async function updatePantryQuantity(itemId: string, quantity: number) {
  const user = await requireUser();

  if (quantity <= 0) {
    await db.pantryItem.deleteMany({ where: { id: itemId, userId: user.id } });
  } else {
    await db.pantryItem.updateMany({
      where: { id: itemId, userId: user.id },
      data: { quantity },
    });
  }

  revalidatePath("/pantry");
  return { ok: true };
}

export async function removePantryItem(itemId: string) {
  const user = await requireUser();
  await db.pantryItem.deleteMany({ where: { id: itemId, userId: user.id } });
  revalidatePath("/pantry");
  return { ok: true };
}
