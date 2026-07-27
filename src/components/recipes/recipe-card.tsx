"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Clock, Flame, Heart, Snowflake, Wind } from "lucide-react";
import { cn, formatMinutes } from "@/lib/utils";
import { RecipeImage } from "./recipe-image";
import { MacroBar } from "@/components/charts/macro-bar";
import { Badge } from "@/components/ui/badge";
import { toggleFavourite } from "@/server/actions/recipes";
import { useOptimistic, useTransition } from "react";

export interface RecipeCardData {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  accent?: string | null;
  prepMinutes: number;
  cookMinutes: number;
  cuisine: string;
  tags: string[];
  equipment: string[];
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  isFavourite: boolean;
}

export function RecipeCard({
  recipe,
  index = 0,
  priority,
}: {
  recipe: RecipeCardData;
  index?: number;
  priority?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [, startTransition] = useTransition();
  const [optimisticFav, setOptimisticFav] = useOptimistic(recipe.isFavourite);

  const totalMinutes = recipe.prepMinutes + recipe.cookMinutes;

  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
        // Stagger caps at 10 so the 40th card doesn't wait 2 seconds to appear.
        delay: Math.min(index, 10) * 0.035,
      }}
      className="group relative"
    >
      <Link href={`/recipes/${recipe.slug}`} className="block">
        <div className="relative">
          <RecipeImage
            src={recipe.imageUrl}
            alt={recipe.title}
            accent={recipe.accent}
            priority={priority}
            className="aspect-[4/5] w-full"
          />

          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap gap-1">
            {recipe.equipment.includes("air-fryer") && (
              <Chip icon={<Wind />} label="Air fryer" />
            )}
            {recipe.tags.includes("freezer") && <Chip icon={<Snowflake />} label="Freezer" />}
          </div>
        </div>

        <div className="mt-3 space-y-2 px-0.5">
          <div>
            <h3 className="font-serif-display text-[16.5px] leading-snug tracking-[-0.012em] text-balance">
              {recipe.title}
            </h3>
            <div className="mt-1 flex items-center gap-2.5 text-[11.5px] text-subtle-foreground">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" />
                {formatMinutes(totalMinutes)}
              </span>
              <span className="inline-flex items-center gap-1 tabular">
                <Flame className="size-3" />
                {Math.round(recipe.kcal)} kcal
              </span>
              <span className="truncate">{recipe.cuisine}</span>
            </div>
          </div>

          <MacroBar
            proteinG={recipe.proteinG}
            carbsG={recipe.carbsG}
            fatG={recipe.fatG}
            height={5}
            showValues={false}
          />
          <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground">
            <span>
              <span className="font-semibold text-foreground tabular">
                {Math.round(recipe.proteinG)}g
              </span>{" "}
              protein
            </span>
            <span className="tabular">{Math.round(recipe.carbsG)}g carbs</span>
            <span className="tabular">{Math.round(recipe.fatG)}g fat</span>
          </div>
        </div>
      </Link>

      {/* Outside the Link so the whole card stays one navigation target. */}
      <button
        type="button"
        aria-label={optimisticFav ? "Remove from favourites" : "Add to favourites"}
        aria-pressed={optimisticFav}
        onClick={() => {
          startTransition(async () => {
            setOptimisticFav(!optimisticFav);
            await toggleFavourite(recipe.id);
          });
        }}
        className={cn(
          "absolute right-2 top-2 flex size-8 items-center justify-center rounded-full transition-all duration-200",
          "glass border border-glass-border",
          "opacity-0 focus-visible:opacity-100 group-hover:opacity-100",
          optimisticFav && "opacity-100",
        )}
      >
        <Heart
          className={cn(
            "size-4 transition-all duration-200",
            optimisticFav ? "scale-110 fill-primary text-primary" : "text-foreground",
          )}
        />
      </button>
    </motion.article>
  );
}

function Chip({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <Badge
      size="sm"
      className="glass border border-glass-border text-foreground backdrop-blur-md"
    >
      <span className="[&_svg]:size-2.5">{icon}</span>
      {label}
    </Badge>
  );
}

export function RecipeGrid({ recipes }: { recipes: RecipeCardData[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 lg:grid-cols-4">
      {recipes.map((recipe, index) => (
        <RecipeCard key={recipe.id} recipe={recipe} index={index} priority={index < 4} />
      ))}
    </div>
  );
}
