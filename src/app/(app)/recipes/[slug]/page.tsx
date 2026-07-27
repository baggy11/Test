import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Clock, Flame, Users, Utensils } from "lucide-react";
import { requireOnboardedUser } from "@/lib/auth/guards";
import { getRecipeBySlug } from "@/server/queries/recipes";
import { db } from "@/lib/db";
import { formatMinutes } from "@/lib/utils";
import { RecipeImage } from "@/components/recipes/recipe-image";
import { RecipeWorkspace } from "@/components/recipes/recipe-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recipe = await db.recipe.findUnique({
    where: { slug },
    select: { title: true, description: true },
  });
  return {
    title: recipe?.title ?? "Recipe",
    description: recipe?.description ?? undefined,
  };
}

export default async function RecipePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireOnboardedUser();
  const recipe = await getRecipeBySlug(slug, user.id);

  if (!recipe) notFound();

  const collections = await db.collection.findMany({
    where: { userId: user.id },
    select: { id: true, name: true },
    orderBy: { sortOrder: "asc" },
  });

  const totalMinutes = recipe.prepMinutes + recipe.cookMinutes;

  return (
    <article className="space-y-6 pb-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/recipes">
          <ArrowLeft /> All recipes
        </Link>
      </Button>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
        <div className="space-y-5">
          <RecipeImage
            src={recipe.imageUrl}
            alt={recipe.title}
            accent={recipe.accent}
            priority
            sizes="(min-width: 1024px) 55vw, 100vw"
            rounded="rounded-3xl"
            className="aspect-[4/3] w-full"
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="soft">{recipe.cuisine}</Badge>
              {recipe.equipment.map((item) => (
                <Badge key={item} variant="outline" className="capitalize">
                  {item.replace("-", " ")}
                </Badge>
              ))}
              {recipe.sourceUrl && (
                <Badge variant="outline">
                  <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {recipe.sourceName ?? "Source"}
                  </a>
                </Badge>
              )}
            </div>

            <div>
              <h1 className="font-serif-display text-[clamp(1.75rem,4vw,2.5rem)] leading-[1.1] tracking-display text-balance">
                {recipe.title}
              </h1>
              {recipe.subtitle && (
                <p className="mt-1.5 text-[15px] italic text-muted-foreground">
                  {recipe.subtitle}
                </p>
              )}
            </div>

            {recipe.description && (
              <p className="text-pretty text-[14.5px] leading-relaxed text-muted-foreground">
                {recipe.description}
              </p>
            )}

            <dl className="flex flex-wrap gap-x-6 gap-y-2 border-y border-border py-3.5">
              <Meta icon={<Clock />} label="Total" value={formatMinutes(totalMinutes)} />
              <Meta icon={<Utensils />} label="Prep" value={formatMinutes(recipe.prepMinutes)} />
              <Meta icon={<Flame />} label="Cook" value={formatMinutes(recipe.cookMinutes)} />
              <Meta
                icon={<Users />}
                label="Serves"
                value={String(recipe.servings)}
              />
            </dl>
          </div>
        </div>

        <RecipeWorkspace recipe={recipe} collections={collections} />
      </div>
    </article>
  );
}

function Meta({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-subtle-foreground [&_svg]:size-4">{icon}</span>
      <div>
        <dt className="text-[10.5px] uppercase tracking-wider text-subtle-foreground">{label}</dt>
        <dd className="text-[13.5px] font-medium tabular">{value}</dd>
      </div>
    </div>
  );
}
