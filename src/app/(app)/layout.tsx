import { requireUser } from "@/lib/auth/guards";
import { AppShell } from "@/components/shell/app-shell";
import { db } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  // The command palette searches recipes without a round-trip on every
  // keystroke. Loading a lightweight index once per session is far cheaper than
  // debounced queries, and the library is small enough for this to be sane —
  // past a few thousand recipes this should become a server-side search.
  const recipes = await db.recipe.findMany({
    where: { OR: [{ isPublic: true }, { authorId: user.id }] },
    select: { id: true, slug: true, title: true, cuisine: true, kcal: true, proteinG: true },
    orderBy: { title: "asc" },
    take: 500,
  });

  return (
    <AppShell
      user={{ name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
      recipeIndex={recipes}
    >
      {children}
    </AppShell>
  );
}
