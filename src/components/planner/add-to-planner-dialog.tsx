"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  MEAL_SLOTS,
  SLOT_LABELS,
  addDays,
  toDateKey,
  todayPlanDate,
  type MealSlotKey,
} from "@/lib/dates";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { addToPlan } from "@/server/actions/planner";

/** Quick "add this recipe to a day" flow from the recipe page. */
export function AddToPlannerDialog({
  open,
  onOpenChange,
  recipeId,
  recipeTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipeId: string;
  recipeTitle: string;
}) {
  const router = useRouter();
  const [dateKey, setDateKey] = React.useState(() => toDateKey(todayPlanDate()));
  const [slot, setSlot] = React.useState<MealSlotKey>("DINNER");
  const [servings, setServings] = React.useState(1);
  const [saving, setSaving] = React.useState(false);

  // Two weeks forward is the realistic planning horizon; further out and people
  // use the planner grid instead.
  const dayOptions = React.useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDays(todayPlanDate(), i)),
    [],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to your plan</DialogTitle>
          <DialogDescription>{recipeTitle}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label>Day</Label>
            <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {dayOptions.map((date, index) => {
                const key = toDateKey(date);
                const active = key === dateKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDateKey(key)}
                    className={cn(
                      "flex min-w-14 shrink-0 flex-col items-center gap-0.5 rounded-xl border px-2.5 py-2 transition-all active:scale-[0.97]",
                      active
                        ? "border-transparent bg-primary text-primary-foreground"
                        : "border-border bg-card hover:border-border-strong",
                    )}
                  >
                    <span className="text-[10px] uppercase tracking-wide opacity-70">
                      {index === 0
                        ? "Today"
                        : index === 1
                          ? "Tmrw"
                          : date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
                    </span>
                    <span className="text-[15px] font-semibold tabular">{date.getUTCDate()}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Meal</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {MEAL_SLOTS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSlot(option)}
                  className={cn(
                    "rounded-xl border px-2 py-2 text-[12px] font-medium transition-all active:scale-[0.97]",
                    slot === option
                      ? "border-transparent bg-primary text-primary-foreground"
                      : "border-border bg-card hover:border-border-strong",
                  )}
                >
                  {SLOT_LABELS[option]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Servings</Label>
            <div className="flex gap-1.5">
              {[0.5, 1, 1.5, 2, 3].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setServings(value)}
                  className={cn(
                    "flex-1 rounded-xl border py-2 text-[12.5px] font-medium tabular transition-all active:scale-[0.97]",
                    servings === value
                      ? "border-transparent bg-primary text-primary-foreground"
                      : "border-border bg-card hover:border-border-strong",
                  )}
                >
                  {value}×
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              const result = await addToPlan({ recipeId, dateKey, slot, servings });
              setSaving(false);
              if (result.error) {
                toast.error(result.error);
                return;
              }
              toast.success("Added to your plan");
              onOpenChange(false);
              router.refresh();
            }}
          >
            Add to plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
