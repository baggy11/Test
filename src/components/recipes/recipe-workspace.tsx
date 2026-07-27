"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  BookmarkPlus,
  CalendarPlus,
  Check,
  ChefHat,
  Heart,
  Minus,
  Plus,
  Sparkles,
} from "lucide-react";
import { cn, formatQuantity, round } from "@/lib/utils";
import { formatUnit, type Unit } from "@/lib/units";
import { scaleQuantity } from "@/lib/nutrition/recipe";
import { MacroBar } from "@/components/charts/macro-bar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logCooked, toggleFavourite, toggleRecipeInCollection } from "@/server/actions/recipes";
import { CookMode } from "./cook-mode";
import { AddToPlannerDialog } from "@/components/planner/add-to-planner-dialog";
import type { RecipeDetail } from "@/server/queries/recipes";

export function RecipeWorkspace({
  recipe,
  collections,
}: {
  recipe: RecipeDetail;
  collections: Array<{ id: string; name: string }>;
}) {
  const [servings, setServings] = React.useState(recipe.servings);
  const [favourite, setFavourite] = React.useState(recipe.isFavourite);
  const [cookModeOpen, setCookModeOpen] = React.useState(false);
  const [plannerOpen, setPlannerOpen] = React.useState(false);
  const [checked, setChecked] = React.useState<Set<string>>(new Set());
  const [inCollections, setInCollections] = React.useState<Set<string>>(
    new Set(recipe.collections.map((c) => c.collection.id)),
  );

  const factor = servings / recipe.servings;

  // Per-serving macros are invariant under scaling — that is the point of
  // "per serving" — so only the ingredient quantities move.
  const perServing = {
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    carbsG: recipe.carbsG,
    fatG: recipe.fatG,
    fiberG: recipe.fiberG,
  };

  const ingredients = recipe.ingredients;
  const grouped = React.useMemo(() => {
    const groups = new Map<string, typeof ingredients>();
    for (const ingredient of ingredients) {
      const key = ingredient.group ?? "";
      const bucket = groups.get(key);
      if (bucket) bucket.push(ingredient);
      else groups.set(key, [ingredient]);
    }
    return [...groups.entries()];
  }, [ingredients]);

  return (
    <>
      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        {/* ------------------------------ Nutrition ------------------------ */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-subtle-foreground">
              Per serving
            </h2>
            <span className="text-[26px] font-semibold leading-none tracking-[-0.02em]">
              {Math.round(perServing.kcal)}
              <span className="ml-1 text-[13px] font-normal text-muted-foreground">kcal</span>
            </span>
          </div>

          <MacroBar
            proteinG={perServing.proteinG}
            carbsG={perServing.carbsG}
            fatG={perServing.fatG}
            fiberG={perServing.fiberG}
            height={9}
          />
        </section>

        {/* ------------------------------ Actions -------------------------- */}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => setCookModeOpen(true)} size="lg">
            <ChefHat /> Cook now
          </Button>
          <Button variant="outline" size="lg" onClick={() => setPlannerOpen(true)}>
            <CalendarPlus /> Add to plan
          </Button>

          <Button
            variant={favourite ? "soft" : "outline"}
            onClick={async () => {
              setFavourite(!favourite);
              await toggleFavourite(recipe.id);
            }}
          >
            <Heart className={cn(favourite && "fill-current")} />
            {favourite ? "Saved" : "Save"}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <BookmarkPlus /> Collections
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Add to collection</DropdownMenuLabel>
              {collections.map((collection) => (
                <DropdownMenuCheckboxItem
                  key={collection.id}
                  checked={inCollections.has(collection.id)}
                  onCheckedChange={async () => {
                    const next = new Set(inCollections);
                    if (next.has(collection.id)) next.delete(collection.id);
                    else next.add(collection.id);
                    setInCollections(next);
                    await toggleRecipeInCollection(collection.id, recipe.id);
                  }}
                >
                  {collection.name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Button asChild variant="ghost" size="sm" className="w-full">
          <a href={`/coach/improve?recipe=${recipe.slug}`}>
            <Sparkles /> Make it higher protein, lower calorie, or air fryer
          </a>
        </Button>

        <Separator />

        {/* ---------------------------- Ingredients ------------------------ */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Ingredients</h2>

            <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setServings(Math.max(1, servings - 1))}
                disabled={servings <= 1}
                aria-label="Fewer servings"
              >
                <Minus />
              </Button>
              <span className="min-w-14 text-center text-[12.5px] font-medium tabular">
                {servings} {servings === 1 ? "serving" : "servings"}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setServings(Math.min(24, servings + 1))}
                disabled={servings >= 24}
                aria-label="More servings"
              >
                <Plus />
              </Button>
            </div>
          </div>

          {factor !== 1 && (
            <p className="mb-3 rounded-lg bg-primary-soft px-3 py-2 text-[12px] text-primary-soft-foreground">
              Scaled {round(factor, 2)}×. Spices scale gently on purpose — doubling a
              recipe doesn&rsquo;t mean doubling the chilli.
            </p>
          )}

          <div className="space-y-4">
            {grouped.map(([group, items]) => (
              <div key={group || "main"} className="space-y-0.5">
                {group && (
                  <p className="pb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                    {group}
                  </p>
                )}
                {items.map((item) => {
                  const quantity = scaleQuantity(
                    item.quantity,
                    factor,
                    item.ingredient.category,
                  );
                  const isChecked = checked.has(item.id);

                  return (
                    <label
                      key={item.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent",
                        isChecked && "opacity-45",
                      )}
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => {
                          const next = new Set(checked);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          setChecked(next);
                        }}
                        className="mt-0.5"
                      />
                      <span className={cn("text-[13.5px] leading-relaxed", isChecked && "line-through")}>
                        <span className="font-medium tabular">
                          {formatQuantity(quantity)}
                          {formatUnit(item.unit as Unit, quantity) &&
                            ` ${formatUnit(item.unit as Unit, quantity)}`}
                        </span>{" "}
                        {item.ingredient.name.toLowerCase()}
                        {item.note && (
                          <span className="text-muted-foreground">, {item.note}</span>
                        )}
                        {item.optional && (
                          <Badge size="sm" variant="outline" className="ml-1.5 align-middle">
                            optional
                          </Badge>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <Separator />

        {/* ------------------------------- Method -------------------------- */}
        <section>
          <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.01em]">Method</h2>
          <ol className="space-y-4">
            {recipe.steps.map((step) => (
              <li key={step.id} className="flex gap-3.5">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[11.5px] font-semibold text-primary-soft-foreground tabular">
                  {step.index + 1}
                </span>
                <div className="space-y-1">
                  <p className="text-pretty text-[14px] leading-relaxed">{step.text}</p>
                  {step.tip && (
                    <p className="text-[12.5px] italic text-muted-foreground">{step.tip}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            await logCooked(recipe.id);
            toast.success("Logged", { description: `${recipe.title} added to recently cooked.` });
          }}
        >
          <Check /> I cooked this
        </Button>
      </div>

      <CookMode
        open={cookModeOpen}
        onOpenChange={setCookModeOpen}
        recipe={recipe}
        servings={servings}
      />

      <AddToPlannerDialog
        open={plannerOpen}
        onOpenChange={setPlannerOpen}
        recipeId={recipe.id}
        recipeTitle={recipe.title}
      />
    </>
  );
}
