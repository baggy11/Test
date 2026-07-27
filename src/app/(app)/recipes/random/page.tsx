import { redirect } from "next/navigation";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";

// Never cached — the whole point is a different answer each time.
export const dynamic = "force-dynamic";

/**
 * Surprise me.
 *
 * Uses a random offset rather than `ORDER BY random()`, which would sort the
 * whole table on every visit. Preferences are respected — a "random" recipe
 * that ignores your exclusions is not a delight, it's a bug.
 */
export default async function RandomRecipePage() {
  const user = await requireOnboardedUser();

  const excludesFish = user.profile.dislikedIngredients.includes("fish");
  const exceptionTags = user.profile.allowedExceptions.map((e) => `fish-${e.toLowerCase()}`);

  const where = {
    OR: [{ isPublic: true }, { authorId: user.id }],
    ...(excludesFish
      ? {
          AND: [
            exceptionTags.length > 0
              ? { OR: [{ containsFish: false }, { tags: { hasSome: exceptionTags } }] }
              : { containsFish: false },
          ],
        }
      : {}),
  };

  const count = await db.recipe.count({ where });
  if (count === 0) redirect("/recipes");

  const [recipe] = await db.recipe.findMany({
    where,
    select: { slug: true },
    skip: Math.floor(Math.random() * count),
    take: 1,
  });

  redirect(recipe ? `/recipes/${recipe.slug}` : "/recipes");
}
