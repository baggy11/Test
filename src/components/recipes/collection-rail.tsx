import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RecipeImage } from "./recipe-image";
import { pluralise } from "@/lib/utils";

interface CollectionCard {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  accent: string;
  _count: { recipes: number };
  recipes: Array<{
    recipe: { id: string; imageUrl: string | null; accent: string; title: string };
  }>;
}

/**
 * Editorial collection rail.
 *
 * A 2×2 mosaic of member recipes rather than one cover image — it shows what is
 * actually inside, and it degrades gracefully when a collection has fewer than
 * four recipes because the gradient placeholders are designed, not empty.
 */
export function CollectionRail({ collections }: { collections: CollectionCard[] }) {
  if (collections.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Collections</h2>
        <Link
          href="/recipes/collections"
          className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
        >
          See all <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {collections.map((collection) => (
          <Link
            key={collection.id}
            href={`/recipes?collection=${collection.slug}`}
            className="group w-44 shrink-0 sm:w-48"
          >
            <div className="grid aspect-square grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-2xl border border-border bg-card p-1 transition-shadow duration-300 group-hover:shadow-elevation-medium">
              {Array.from({ length: 4 }, (_, i) => {
                const entry = collection.recipes[i];
                return entry ? (
                  <RecipeImage
                    key={entry.recipe.id}
                    src={entry.recipe.imageUrl}
                    alt={entry.recipe.title}
                    accent={entry.recipe.accent}
                    rounded="rounded-lg"
                    sizes="96px"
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

            <div className="mt-2 px-0.5">
              <p className="font-serif-display text-[14.5px] leading-snug tracking-[-0.01em]">
                {collection.name}
              </p>
              <p className="text-[11.5px] text-subtle-foreground">
                {collection._count.recipes} {pluralise(collection._count.recipes, "recipe")}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
