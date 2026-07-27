import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";

const COOKIE_NAME = "mise_session";
const SESSION_DAYS = 30;
/** Refresh the expiry only once a day, so we aren't writing on every request. */
const REFRESH_THRESHOLD_MS = 1000 * 60 * 60 * 24;

/**
 * Sessions are opaque random tokens, and only their SHA-256 hash is persisted.
 * A database leak therefore yields no usable sessions. The token has 256 bits of
 * entropy, so it needs no salt or slow hash — those defend against guessable
 * inputs, which a CSPRNG token is not.
 */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function createSession(userId: string, userAgent?: string) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);

  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, userAgent },
  });

  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });

  return token;
}

/**
 * Resolves the signed-in user.
 *
 * Wrapped in React's `cache` so that a page, its layout and half a dozen
 * components can each ask "who is this?" and share one query per request.
 */
export const getSession = cache(async () => {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { profile: true } } },
  });

  if (!session) return null;

  if (session.expiresAt < new Date()) {
    // Expired sessions are deleted on sight rather than left to a cron.
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return session;
});

export async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

/** Slides the expiry forward for an active user. Called from middleware-ish paths. */
export async function touchSession() {
  const session = await getSession();
  if (!session) return;
  if (Date.now() - session.lastUsedAt.getTime() < REFRESH_THRESHOLD_MS) return;

  await db.session.update({
    where: { id: session.id },
    data: {
      lastUsedAt: new Date(),
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    },
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;

  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  store.delete(COOKIE_NAME);
}

/** Revokes every session for a user — used after a password change. */
export async function destroyAllSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

/**
 * Constant-time string comparison, for anywhere we compare a secret that isn't
 * already reduced to a hash lookup.
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
