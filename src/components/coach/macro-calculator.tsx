"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, Info, Save } from "lucide-react";
import { cn, round } from "@/lib/utils";
import { ACTIVITY_LABELS, type ActivityLevel } from "@/lib/nutrition/energy";
import { GOALS, calculateTargets, projectGoal, type GoalType } from "@/lib/nutrition/targets";
import { MACROS } from "@/lib/nutrition/macros";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveTargetOverride } from "@/server/actions/profile";

interface ProfileSnapshot {
  heightCm: number;
  weightKg: number;
  birthYear: number;
  sex: "MALE" | "FEMALE";
  activityLevel: ActivityLevel;
  goal: GoalType;
  bodyFatPct: number | null;
  targetWeightKg: number | null;
  targetBodyFatPct: number | null;
}

/**
 * Live macro calculator.
 *
 * Everything recalculates as you drag, and the *rationale* is shown alongside
 * the numbers. That transparency is the point: a calculator that hands you
 * "2,358 kcal" and no reasoning is indistinguishable from a random number, and
 * people abandon targets they don't understand.
 */
export function MacroCalculator({
  profile,
  currentTarget,
}: {
  profile: ProfileSnapshot;
  currentTarget:
    | { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number; strategy: string }
    | null
    | undefined;
}) {
  const router = useRouter();
  const [weight, setWeight] = React.useState(profile.weightKg);
  const [bodyFat, setBodyFat] = React.useState(profile.bodyFatPct ?? undefined);
  const [activity, setActivity] = React.useState<ActivityLevel>(profile.activityLevel);
  const [goal, setGoal] = React.useState<GoalType>(profile.goal);
  const [proteinPerKg, setProteinPerKg] = React.useState(2.2);
  const [adjustment, setAdjustment] = React.useState<number | undefined>(undefined);
  const [saving, setSaving] = React.useState(false);

  const age = new Date().getFullYear() - profile.birthYear;

  const result = React.useMemo(
    () =>
      calculateTargets({
        weightKg: weight,
        heightCm: profile.heightCm,
        age,
        sex: profile.sex,
        activityLevel: activity,
        goal,
        bodyFatPct: bodyFat ?? null,
        proteinPerKg,
        calorieAdjustmentOverride: adjustment,
      }),
    [weight, profile.heightCm, age, profile.sex, activity, goal, bodyFat, proteinPerKg, adjustment],
  );

  // Reset the manual calorie nudge when the goal changes, or the slider keeps
  // overriding the new goal's default and looks broken.
  React.useEffect(() => setAdjustment(undefined), [goal]);

  const effectiveAdjustment = adjustment ?? GOALS[goal].calorieAdjustment;

  const projection = profile.targetWeightKg
    ? projectGoal({
        currentWeightKg: weight,
        targetWeightKg: profile.targetWeightKg,
        dailyCalories: result.calories,
        tdee: result.tdee,
      })
    : null;

  const macroRows = [
    { key: "protein" as const, grams: result.proteinG, kcal: result.proteinG * 4 },
    { key: "carbs" as const, grams: result.carbsG, kcal: result.carbsG * 4 },
    { key: "fat" as const, grams: result.fatG, kcal: result.fatG * 9 },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* ------------------------------- Inputs ---------------------------- */}
      <Card className="space-y-5 p-5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Your numbers</h2>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="weight">Weight (kg)</Label>
            <Input
              id="weight"
              type="number"
              step="0.1"
              inputMode="decimal"
              value={weight}
              onChange={(event) => setWeight(Number(event.target.value) || 0)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bodyfat">Body fat (%)</Label>
            <Input
              id="bodyfat"
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder="optional"
              value={bodyFat ?? ""}
              onChange={(event) => {
                const value = Number(event.target.value);
                setBodyFat(event.target.value === "" || !Number.isFinite(value) ? undefined : value);
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Activity</Label>
          <Select value={activity} onValueChange={(value) => setActivity(value as ActivityLevel)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) => (
                <SelectItem key={level} value={level}>
                  <span className="font-medium">{ACTIVITY_LABELS[level].title}</span>
                  <span className="ml-1.5 text-subtle-foreground">
                    — {ACTIVITY_LABELS[level].detail}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11.5px] leading-relaxed text-subtle-foreground">
            This already includes your training. Picking a level above what you actually do is
            the most common reason a deficit doesn&rsquo;t work.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Phase</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(GOALS) as GoalType[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setGoal(option)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.98]",
                  goal === option
                    ? "border-transparent bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-border-strong",
                )}
              >
                <span className="block text-[12.5px] font-medium">{GOALS[option].title}</span>
                <span
                  className={cn(
                    "block text-[10.5px] leading-tight",
                    goal === option ? "opacity-80" : "text-subtle-foreground",
                  )}
                >
                  {GOALS[option].detail}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label>Calorie adjustment</Label>
            <span className="text-[12.5px] font-medium tabular">
              {effectiveAdjustment > 0 ? "+" : ""}
              {Math.round(effectiveAdjustment * 100)}%
            </span>
          </div>
          <Slider
            value={[Math.round(effectiveAdjustment * 100)]}
            min={-35}
            max={25}
            step={1}
            onValueChange={([value]) => setAdjustment((value ?? 0) / 100)}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label>Protein</Label>
            <span className="text-[12.5px] font-medium tabular">{proteinPerKg} g/kg</span>
          </div>
          <Slider
            value={[proteinPerKg * 10]}
            min={16}
            max={30}
            step={1}
            onValueChange={([value]) => setProteinPerKg((value ?? 22) / 10)}
          />
        </div>
      </Card>

      {/* ------------------------------- Results --------------------------- */}
      <div className="space-y-4">
        <Card className="p-5">
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                Daily target
              </p>
              <p className="text-[34px] font-semibold leading-none tracking-[-0.025em]">
                {result.calories.toLocaleString()}
                <span className="ml-1.5 text-[14px] font-normal text-muted-foreground">kcal</span>
              </p>
            </div>
            <div className="text-right text-[11.5px] text-subtle-foreground tabular">
              <p>BMR {result.bmr.toLocaleString()}</p>
              <p>TDEE {result.tdee.toLocaleString()}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {macroRows.map((row) => {
              const pct = (row.kcal / result.calories) * 100;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-baseline justify-between text-[12.5px]">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: MACROS[row.key].color }}
                        aria-hidden
                      />
                      <span className="text-muted-foreground">{MACROS[row.key].label}</span>
                    </span>
                    <span className="tabular">
                      <span className="font-medium">{row.grams}g</span>
                      <span className="ml-1.5 text-subtle-foreground">{Math.round(pct)}%</span>
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{ width: `${pct}%`, backgroundColor: MACROS[row.key].color }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="flex items-baseline justify-between border-t border-border pt-2.5 text-[12.5px]">
              <span className="flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: MACROS.fiber.color }}
                  aria-hidden
                />
                <span className="text-muted-foreground">Fibre</span>
              </span>
              <span className="font-medium tabular">{result.fiberG}g</span>
            </div>
          </div>

          {projection?.weeks && (
            <p className="mt-4 rounded-xl bg-primary-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-primary-soft-foreground">
              At {round(Math.abs(projection.weeklyChangeKg), 2)} kg a week, you&rsquo;d reach{" "}
              {profile.targetWeightKg} kg in roughly{" "}
              <strong>
                {projection.weeks[0]}–{projection.weeks[1]} weeks
              </strong>
              .
            </p>
          )}

          <Button
            className="mt-4 w-full"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              const saved = await saveTargetOverride({
                calories: result.calories,
                proteinG: result.proteinG,
                carbsG: result.carbsG,
                fatG: result.fatG,
                fiberG: result.fiberG,
                strategy: goal,
              });
              setSaving(false);
              if (saved.error) toast.error(saved.error);
              else {
                toast.success("Targets updated");
                router.refresh();
              }
            }}
          >
            <Save /> Set as my targets
          </Button>

          {currentTarget && (
            <p className="mt-2 text-center text-[11.5px] text-subtle-foreground tabular">
              Currently {currentTarget.calories} kcal · {currentTarget.proteinG}P /{" "}
              {currentTarget.carbsG}C / {currentTarget.fatG}F
            </p>
          )}
        </Card>

        {result.warnings.length > 0 && (
          <Card className="space-y-2 border-[color-mix(in_oklch,var(--warning)_40%,var(--border))] p-4">
            {result.warnings.map((warning) => (
              <p key={warning} className="flex gap-2 text-[12.5px] leading-relaxed">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" />
                <span>{warning}</span>
              </p>
            ))}
          </Card>
        )}

        <Card className="p-5">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-semibold">
            <Info className="size-3.5 text-muted-foreground" />
            Why these numbers
          </h3>
          <ul className="space-y-2">
            {result.rationale.map((line) => (
              <li key={line} className="flex gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-border-strong" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
