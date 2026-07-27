import "server-only";

import { redirect } from "next/navigation";
import { getSession } from "./session";

/**
 * Requires a signed-in user, redirecting if absent.
 *
 * Every authenticated page calls this at the top rather than relying on
 * middleware alone. Middleware runs on the edge and can't see the database, so
 * treating it as the only gate would mean a deleted user keeps working until
 * their cookie expires. Defence in depth: middleware for the fast redirect, this
 * for the actual authorisation.
 */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

/** Requires a user who has finished onboarding. */
export async function requireOnboardedUser() {
  const user = await requireUser();
  if (!user.profile?.onboardedAt) redirect("/onboarding");
  return { ...user, profile: user.profile! };
}
