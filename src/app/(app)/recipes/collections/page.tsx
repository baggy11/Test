import Link from "next/link";
import { FolderPlus, Library } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { getCollections } from "@/server/queries/recipes";
import { pluralise } from "@/lib/utils";
import { PageHeader } from "@/components/shell/page-header";
import { RecipeImage } from "@/components/recipes/recipe-image";
import { EmptyState } from "@/components/ui/empty-state";
import { CreateCollectionDialog } from "@/components/recipes/create-collection-dialog";

export const metadata = { title: "Collections" };

export default async function CollectionsPage() {
  const user = await requireOnboardedUser();
  const collections = await getCollections(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Collections"
        subtitle="Your own shelves — themed weeks, favourites, whatever you cook in batches"
        actions={<CreateCollectionDialog />}
      />

      {collections.length === 0 ? (
        <EmptyState
          icon={<Library />}
          title="No collections yet"
          description="Group recipes into shelves — “Greek Week”, “Best Burgers”, “Sunday Prep”. They show up at the top of your library."
          action={<CreateCollectionDialog trigger={<span className="inline-flex items-center gap-1.5"><FolderPlus className="size-4" /> Create one</span>} />}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link
              key={collection.id}
              href={`/recipes?collection=${collection.slug}`}
              className="group space-y-3"
            >
              <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-2xl border border-border bg-card p-1 transition-shadow duration-300 group-hover:shadow-elevation-medium">
                {Array.from({ length: 4 }, (_, i) => {
                  const entry = collection.recipes[i];
                  return entry ? (
                    <RecipeImage
                      key={entry.recipe.id}
                      src={entry.recipe.imageUrl}
                      alt={entry.recipe.title}
                      accent={entry.recipe.accent}
                      rounded="rounded-lg"
                      sizes="160px"
                      className="size-full"
                    />
                  ) : (
                    <div
                      key={`empty-${i}`}
                      className="size-full rounded-lg"
                      style={{
                        background: `color-mix(in oklch, var(--accent-${collection.accent}) 10%, var(--muted))`,
                      }}
                    />
                  );
                })}
              </div>

              <div>
                <h2 className="font-serif-display text-[16px] tracking-[-0.012em]">
                  {collection.name}
                </h2>
                {collection.description && (
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    {collection.description}
                  </p>
                )}
                <p className="mt-1 text-[11.5px] text-subtle-foreground">
                  {collection._count.recipes} {pluralise(collection._count.recipes, "recipe")}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
