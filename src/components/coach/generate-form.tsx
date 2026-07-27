"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { generateRecipeAction } from "@/server/actions/ai";

const CUISINES = ["Greek", "Italian", "Asian", "Mexican", "American", "Thai", "Korean", "Japanese", "Middle Eastern", "Spanish"];
const EQUIPMENT = [
  { value: "air-fryer", label: "Air fryer" },
  { value: "thermomix", label: "Thermomix" },
  { value: "oven", label: "Oven" },
  { value: "hob", label: "Hob" },
];
const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack", "dessert"];

export function GenerateForm({
  pantryNames,
  preferredCuisines,
  preferredEquipment,
  aiReady,
  suggestedKcal,
  suggestedProtein,
  excluded,
  exceptions,
}: {
  pantryNames: string[];
  preferredCuisines: string[];
  preferredEquipment: string[];
  aiReady: boolean;
  suggestedKcal?: number;
  suggestedProtein?: number;
  excluded: string[];
  exceptions: string[];
}) {
  const router = useRouter();
  const [have, setHave] = React.useState<string[]>([]);
  const [draft, setDraft] = React.useState("");
  const [cuisine, setCuisine] = React.useState<string | undefined>(preferredCuisines[0]);
  const [mealType, setMealType] = React.useState<string | undefined>();
  const [equipment, setEquipment] = React.useState<string[]>([]);
  const [maxMinutes, setMaxMinutes] = React.useState("");
  const [targetKcal, setTargetKcal] = React.useState(suggestedKcal ? String(suggestedKcal) : "");
  const [targetProtein, setTargetProtein] = React.useState(
    suggestedProtein ? String(suggestedProtein) : "",
  );
  const [mood, setMood] = React.useState("");
  const [pending, setPending] = React.useState(false);

  const addIngredient = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || have.includes(trimmed)) return;
    setHave((current) => [...current, trimmed]);
    setDraft("");
  };

  return (
    <div className="space-y-4">
      {/* --------------------------- Ingredients -------------------------- */}
      <Card className="space-y-3 p-5">
        <div>
          <Label>What have you got?</Label>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Staples like oil, salt and garlic are assumed — you don&rsquo;t need to list them.
          </p>
        </div>

        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addIngredient(draft);
          }}
        >
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Chicken, Philadelphia, rice, tomatoes…"
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Add ingredient">
            <Plus />
          </Button>
        </form>

        {have.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {have.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-[12px] font-medium text-primary-soft-foreground"
              >
                {item}
                <button
                  type="button"
                  onClick={() => setHave((current) => current.filter((i) => i !== item))}
                  aria-label={`Remove ${item}`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {pantryNames.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
              From your pantry
            </p>
            <div className="flex flex-wrap gap-1.5">
              {pantryNames
                .filter((item) => !have.includes(item))
                .slice(0, 12)
                .map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => addIngredient(item)}
                    className="rounded-full border border-border bg-card px-2.5 py-1 text-[12px] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
                  >
                    + {item}
                  </button>
                ))}
            </div>
          </div>
        )}
      </Card>

      {/* ----------------------------- Constraints ------------------------ */}
      <Card className="space-y-4 p-5">
        <ChipGroup
          label="Cuisine"
          options={CUISINES.map((c) => ({ value: c, label: c }))}
          value={cuisine ? [cuisine] : []}
          onToggle={(value) => setCuisine(cuisine === value ? undefined : value)}
          highlight={preferredCuisines}
        />

        <ChipGroup
          label="Meal"
          options={MEAL_TYPES.map((m) => ({ value: m, label: m }))}
          value={mealType ? [mealType] : []}
          onToggle={(value) => setMealType(mealType === value ? undefined : value)}
        />

        <ChipGroup
          label="Equipment"
          options={EQUIPMENT}
          value={equipment}
          onToggle={(value) =>
            setEquipment((current) =>
              current.includes(value) ? current.filter((v) => v !== value) : [...current, value],
            )
          }
          highlight={preferredEquipment}
        />

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="kcal">Max kcal</Label>
            <Input
              id="kcal"
              type="number"
              inputMode="numeric"
              value={targetKcal}
              onChange={(event) => setTargetKcal(event.target.value)}
              placeholder="any"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="protein">Min protein</Label>
            <Input
              id="protein"
              type="number"
              inputMode="numeric"
              value={targetProtein}
              onChange={(event) => setTargetProtein(event.target.value)}
              placeholder="any"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="minutes">Max minutes</Label>
            <Input
              id="minutes"
              type="number"
              inputMode="numeric"
              value={maxMinutes}
              onChange={(event) => setMaxMinutes(event.target.value)}
              placeholder="any"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mood">Anything else?</Label>
          <Textarea
            id="mood"
            value={mood}
            onChange={(event) => setMood(event.target.value)}
            placeholder="Something comforting but not heavy. It's raining and I want a bowl of something."
            className="min-h-20"
          />
        </div>
      </Card>

      {excluded.length > 0 && (
        <p className="text-[12px] text-muted-foreground">
          Always excluded: <strong className="text-foreground">{excluded.join(", ")}</strong>
          {exceptions.length > 0 && <> — except {exceptions.join(", ")}, which is allowed.</>}{" "}
          This is enforced after generation, not just requested.
        </p>
      )}

      <Button
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          const result = await generateRecipeAction({
            haveIngredients: have,
            cuisine,
            mealType,
            equipment,
            maxMinutes: maxMinutes ? Number(maxMinutes) : undefined,
            targetKcal: targetKcal ? Number(targetKcal) : undefined,
            targetProteinG: targetProtein ? Number(targetProtein) : undefined,
            mood: mood || undefined,
          });
          setPending(false);

          for (const warning of result.warnings ?? []) toast.info(warning);

          if (!result.ok) {
            toast.error(result.error ?? "Couldn't generate that.");
            return;
          }

          if (result.unmatched?.length) {
            toast.warning(
              `Couldn't place ${result.unmatched.join(", ")} in the food database — those are left out of the macros.`,
            );
          }

          router.push(`/recipes/${result.slug}`);
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
        {pending ? "Working on it…" : aiReady ? "Generate a recipe" : "Find me something"}
      </Button>
    </div>
  );
}

function ChipGroup({
  label,
  options,
  value,
  onToggle,
  highlight = [],
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  value: string[];
  onToggle: (value: string) => void;
  highlight?: string[];
}) {
  return (
    <div className="space-y-2">
      <Label className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
        {label}
      </Label>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = value.includes(option.value);
          const preferred = highlight.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onToggle(option.value)}
              aria-pressed={active}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[12.5px] font-medium capitalize transition-all active:scale-[0.97]",
                active
                  ? "border-transparent bg-primary text-primary-foreground"
                  : preferred
                    ? "border-primary/35 bg-card text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
