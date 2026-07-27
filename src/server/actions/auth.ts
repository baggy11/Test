"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth/session";

export interface ActionState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email("That doesn't look like an email address"),
  password: z.string().min(8, "Use at least 8 characters"),
});

const signUpSchema = credentialsSchema.extend({
  name: z.string().trim().min(1, "What should we call you?").max(80),
});

/** bcrypt cost 12 — ~250 ms on modern hardware, the usual sign-in/brute-force balance. */
const BCRYPT_ROUNDS = 12;

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { name, email, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { fieldErrors: { email: "There's already an account with that email" } };
  }

  const user = await db.user.create({
    data: { name, email, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) },
  });

  await createSession(user.id, await userAgent());
  redirect("/onboarding");
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { email, password } = parsed.data;
  const user = await db.user.findUnique({
    where: { email },
    include: { profile: { select: { onboardedAt: true } } },
  });

  // Always run a hash comparison, even when the user doesn't exist. Returning
  // early would make "no such account" measurably faster than "wrong password"
  // and turn sign-in into an account-enumeration oracle.
  const hash = user?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin";
  const valid = await bcrypt.compare(password, hash);

  if (!user || !valid) {
    return { error: "That email and password don't match." };
  }

  await createSession(user.id, await userAgent());
  redirect(user.profile?.onboardedAt ? "/today" : "/onboarding");
}

export async function signOut() {
  await destroySession();
  redirect("/sign-in");
}

function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !out[key]) out[key] = issue.message;
  }
  return out;
}

async function userAgent() {
  return (await headers()).get("user-agent") ?? undefined;
}
