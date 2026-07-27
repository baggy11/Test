"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { cn, formatMinutes } from "@/lib/utils";
import { SLOT_LABELS, type MealSlotKey } from "@/lib/dates";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RecipeImage } from "@/components/recipes/recipe-image";

export interface PickerRecipe {
  id: string;
  slug: string;
  title: string;
  imageUrl: string | null;
  accent: string;
  mealTypes: string[];
  kcal: number;
  proteinG: number;
  prepMinutes: number;
  cookMinutes: number;
}

export function RecipePickerDialog({
  open,
  onOpenChange,
  recipes,
  slot,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipes: PickerRecipe[];
  slot?: MealSlotKey;
  onSelect: (recipeId: string) => void | Promise<void>;
}) {
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const results = React.useMemo(() => {
    const normalised = query.trim().toLowerCase();
    const matches = normalised
      ? recipes.filter((r) => r.title.toLowerCase().includes(normalised))
      : recipes;

    if (!slot) return matches.slice(0, 60);

    // Recipes tagged for this slot float to the top, but nothing is hidden —
    // people eat leftover curry for breakfast and the app shouldn't argue.
    const slotTag = slot.toLowerCase();
    return [...matches]
      .sort((a, b) => {
        const aMatch = a.mealTypes.includes(slotTag) ? 1 : 0;
        const bMatch = b.mealTypes.includes(slotTag) ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 60);
  }, [query, recipes, slot]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="max-h-[80dvh]">
        <DialogHeader>
          <DialogTitle>Add to {slot ? SLOT_LABELS[slot].toLowerCase() : "plan"}</DialogTitle>
          <DialogDescription>
            {slot ? `Recipes suited to ${SLOT_LABELS[slot].toLowerCase()} first.` : "Pick a recipe."}
          </DialogDescription>
        </DialogHeader>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search recipes…"
            className="pl-9"
          />
        </div>

        <div className="-mx-2 max-h-[46dvh] space-y-0.5 overflow-y-auto px-2">
          {results.map((recipe) => {
            const suited = slot ? recipe.mealTypes.includes(slot.toLowerCase()) : false;
            return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => void onSelect(recipe.id)}
                className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-accent"
              >
                <RecipeImage
                  src={recipe.imageUrl}
                  alt={recipe.title}
                  accent={recipe.accent}
                  rounded="rounded-lg"
                  sizes="48px"
                  className="size-12 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{recipe.title}</p>
                  <p className="text-[11.5px] text-subtle-foreground tabular">
                    {Math.round(recipe.kcal)} kcal · {Math.round(recipe.proteinG)}g protein ·{" "}
                    {formatMinutes(recipe.prepMinutes + recipe.cookMinutes)}
                  </p>
                </div>
                {suited && (
                  <span className={cn("shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-medium text-primary-soft-foreground")}>
                    good fit
                  </span>
                )}
              </button>
            );
          })}

          {results.length === 0 && (
            <p className="py-10 text-center text-[13px] text-muted-foreground">
              No recipes match “{query}”.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
