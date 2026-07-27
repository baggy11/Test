"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { IMPROVE_GOALS, type ImproveGoal } from "@/lib/ai/schemas";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { improveRecipeAction } from "@/server/actions/ai";

export function ImproveForm({
  recipes,
  preselectedId,
  aiReady,
}: {
  recipes: Array<{ id: string; slug: string; title: string; kcal: number; proteinG: number }>;
  preselectedId?: string;
  aiReady: boolean;
}) {
  const router = useRouter();
  const [recipeId, setRecipeId] = React.useState(preselectedId ?? recipes[0]?.id ?? "");
  const [goal, setGoal] = React.useState<ImproveGoal>("higher-protein");
  const [pending, setPending] = React.useState(false);

  const selected = recipes.find((r) => r.id === recipeId);

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="space-y-1.5">
          <Label>Recipe</Label>
          <Select value={recipeId} onValueChange={setRecipeId}>
            <SelectTrigger>
              <SelectValue placeholder="Pick a recipe" />
            </SelectTrigger>
            <SelectContent>
              {recipes.map((recipe) => (
                <SelectItem key={recipe.id} value={recipe.id}>
                  {recipe.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selected && (
            <p className="text-[12px] text-subtle-foreground tabular">
              Currently {Math.round(selected.kcal)} kcal and {Math.round(selected.proteinG)}g
              protein per serving.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label>What should change?</Label>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {IMPROVE_GOALS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setGoal(option.value)}
                aria-pressed={goal === option.value}
                className={cn(
                  "rounded-xl border px-3.5 py-2.5 text-left transition-all active:scale-[0.98]",
                  goal === option.value
                    ? "border-transparent bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-border-strong",
                )}
              >
                <span className="block text-[13px] font-medium">{option.label}</span>
                <span
                  className={cn(
                    "block text-[11px] leading-tight",
                    goal === option.value ? "opacity-80" : "text-subtle-foreground",
                  )}
                >
                  {option.description}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        The rewrite is saved as a new recipe — the original is left alone.
      </p>

      <Button
        size="lg"
        className="w-full"
        disabled={pending || !recipeId || !aiReady}
        onClick={async () => {
          setPending(true);
          const result = await improveRecipeAction({ recipeId, goal });
          setPending(false);

          for (const warning of result.warnings ?? []) toast.info(warning);

          if (!result.ok) {
            toast.error(result.error ?? "Couldn't rewrite that one.");
            return;
          }

          toast.success("Rewritten");
          router.push(`/recipes/${result.slug}`);
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <Wand2 />}
        {pending ? "Rewriting…" : "Rewrite it"}
      </Button>

      {!aiReady && (
        <p className="rounded-xl border border-border bg-surface-sunken px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
          This is the one feature that genuinely needs a model — rewriting a recipe is a
          judgement call, not a lookup. Set{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AI_API_KEY</code> in
          your environment to enable it.
        </p>
      )}
    </div>
  );
}
