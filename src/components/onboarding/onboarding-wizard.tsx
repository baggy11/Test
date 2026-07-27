"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACTIVITY_LABELS, type ActivityLevel } from "@/lib/nutrition/energy";
import { GOALS, calculateTargets, type GoalType } from "@/lib/nutrition/targets";
import { MACROS } from "@/lib/nutrition/macros";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-provider";
import { saveProfile } from "@/server/actions/profile";

const CUISINES = ["Greek", "Italian", "Asian", "Mexican", "American", "Thai", "Korean", "Japanese", "Middle Eastern", "Spanish", "Indian", "British"];
const EQUIPMENT = [
  { value: "air-fryer", label: "Air fryer" },
  { value: "thermomix", label: "Thermomix" },
  { value: "oven", label: "Oven" },
  { value: "blender", label: "Blender" },
];
const PROTEINS = ["Chicken", "Turkey", "Lean beef", "Eggs", "Pork", "Fish", "Tofu", "Halloumi"];
const FOCUS_AREAS = ["Flat stomach", "Bigger chest", "Bigger glutes", "V-taper", "Bigger arms", "Stronger legs", "Better conditioning"];

interface State {
  sex: "MALE" | "FEMALE";
  heightCm: number;
  weightKg: number;
  birthYear: number;
  bodyFatPct?: number;
  activityLevel: ActivityLevel;
  goal: GoalType;
  targetWeightKg?: number;
  targetBodyFatPct?: number;
  focusAreas: string[];
  dislikedIngredients: string[];
  allowedExceptions: string[];
  lovedIngredients: string[];
  preferredCuisines: string[];
  preferredEquipment: string[];
}

const STEPS = ["You", "Training", "Goal", "Food", "Targets"] as const;

/**
 * Onboarding.
 *
 * Five short steps, each answering one question, with the targets computed live
 * on the final step so the user sees *why* the answers mattered before they
 * commit. The alternative — a long form followed by a number — is the pattern
 * that makes people distrust the number.
 */
export function OnboardingWizard({ name }: { name: string }) {
  const reduceMotion = useReducedMotion();
  const [step, setStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [direction, setDirection] = React.useState(1);

  const [state, setState] = React.useState<State>({
    sex: "MALE",
    heightCm: 177,
    weightKg: 72,
    birthYear: new Date().getFullYear() - 30,
    activityLevel: "HIGH",
    goal: "RECOMP",
    focusAreas: [],
    dislikedIngredients: [],
    allowedExceptions: [],
    lovedIngredients: [],
    preferredCuisines: [],
    preferredEquipment: [],
  });

  const set = <K extends keyof State>(key: K, value: State[K]) =>
    setState((current) => ({ ...current, [key]: value }));

  const toggle = (key: "focusAreas" | "lovedIngredients" | "preferredCuisines" | "preferredEquipment" | "dislikedIngredients", value: string) =>
    setState((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((v) => v !== value)
        : [...current[key], value],
    }));

  const go = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const preview = React.useMemo(
    () =>
      calculateTargets({
        weightKg: state.weightKg,
        heightCm: state.heightCm,
        age: new Date().getFullYear() - state.birthYear,
        sex: state.sex,
        activityLevel: state.activityLevel,
        goal: state.goal,
        bodyFatPct: state.bodyFatPct ?? null,
      }),
    [state],
  );

  const submit = async () => {
    setSaving(true);
    const result = await saveProfile(
      {
        heightCm: state.heightCm,
        weightKg: state.weightKg,
        birthYear: state.birthYear,
        sex: state.sex,
        activityLevel: state.activityLevel,
        goal: state.goal,
        bodyFatPct: state.bodyFatPct,
        targetWeightKg: state.targetWeightKg,
        targetBodyFatPct: state.targetBodyFatPct,
        focusAreas: state.focusAreas,
        dislikedIngredients: state.dislikedIngredients.map((d) => d.toLowerCase()),
        allowedExceptions: state.allowedExceptions.map((d) => d.toLowerCase()),
        lovedIngredients: state.lovedIngredients.map((d) => d.toLowerCase()),
        preferredCuisines: state.preferredCuisines,
        preferredEquipment: state.preferredEquipment,
      },
      { completeOnboarding: true },
    );

    // A redirect inside the action throws, so reaching here means it returned.
    setSaving(false);
    if (result?.error) toast.error(result.error);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4">
        <span className="font-serif-display text-lg tracking-display">Mise</span>
        <ThemeToggle />
      </header>

      <div className="mx-auto w-full max-w-xl px-5">
        <div className="mb-8 flex gap-1.5">
          {STEPS.map((label, index) => (
            <div key={label} className="flex-1 space-y-1.5">
              <div className="h-1 overflow-hidden rounded-full bg-surface-sunken">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={false}
                  animate={{ width: index <= step ? "100%" : "0%" }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <span
                className={cn(
                  "hidden text-[10.5px] font-medium sm:block",
                  index <= step ? "text-foreground" : "text-subtle-foreground",
                )}
              >
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <main className="mx-auto w-full max-w-xl flex-1 px-5 pb-32">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            initial={reduceMotion ? false : { opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 0 && (
              <Step
                title={`Hi ${name}. Let's get your numbers.`}
                subtitle="Used to work out what you burn. Nothing here is shared with anyone."
              >
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Height (cm)">
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={state.heightCm}
                      onChange={(e) => set("heightCm", Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="Weight (kg)">
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={state.weightKg}
                      onChange={(e) => set("weightKg", Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field label="Year of birth">
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={state.birthYear}
                      onChange={(e) => set("birthYear", Number(e.target.value) || 0)}
                    />
                  </Field>
                  <Field
                    label="Body fat (%)"
                    hint="Optional, but it makes the estimate noticeably more accurate."
                  >
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      placeholder="optional"
                      value={state.bodyFatPct ?? ""}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        set("bodyFatPct", e.target.value === "" || !Number.isFinite(value) ? undefined : value);
                      }}
                    />
                  </Field>
                </div>

                <Field label="Sex" hint="Used by the metabolic formula, nothing else.">
                  <div className="grid grid-cols-2 gap-2">
                    {(["MALE", "FEMALE"] as const).map((option) => (
                      <Choice
                        key={option}
                        active={state.sex === option}
                        onClick={() => set("sex", option)}
                      >
                        {option === "MALE" ? "Male" : "Female"}
                      </Choice>
                    ))}
                  </div>
                </Field>
              </Step>
            )}

            {step === 1 && (
              <Step
                title="How much do you move?"
                subtitle="Be honest — this already accounts for your training, and overstating it is the most common reason progress stalls."
              >
                <div className="space-y-2">
                  {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) => (
                    <Choice
                      key={level}
                      active={state.activityLevel === level}
                      onClick={() => set("activityLevel", level)}
                      className="w-full text-left"
                    >
                      <span className="block text-[14px] font-medium">
                        {ACTIVITY_LABELS[level].title}
                      </span>
                      <span
                        className={cn(
                          "block text-[12px]",
                          state.activityLevel === level ? "opacity-80" : "text-subtle-foreground",
                        )}
                      >
                        {ACTIVITY_LABELS[level].detail}
                      </span>
                    </Choice>
                  ))}
                </div>
              </Step>
            )}

            {step === 2 && (
              <Step title="What are you working towards?" subtitle="You can change this whenever.">
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(GOALS) as GoalType[]).map((option) => (
                    <Choice
                      key={option}
                      active={state.goal === option}
                      onClick={() => set("goal", option)}
                      className="text-left"
                    >
                      <span className="block text-[14px] font-medium">{GOALS[option].title}</span>
                      <span
                        className={cn(
                          "block text-[12px] leading-tight",
                          state.goal === option ? "opacity-80" : "text-subtle-foreground",
                        )}
                      >
                        {GOALS[option].detail}
                      </span>
                    </Choice>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Field label="Target weight (kg)">
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      placeholder="optional"
                      value={state.targetWeightKg ?? ""}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        set("targetWeightKg", e.target.value === "" ? undefined : value);
                      }}
                    />
                  </Field>
                  <Field label="Target body fat (%)">
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      placeholder="optional"
                      value={state.targetBodyFatPct ?? ""}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        set("targetBodyFatPct", e.target.value === "" ? undefined : value);
                      }}
                    />
                  </Field>
                </div>

                <Field label="What do you most want to change?">
                  <ChipRow
                    options={FOCUS_AREAS}
                    selected={state.focusAreas}
                    onToggle={(value) => toggle("focusAreas", value)}
                  />
                </Field>
              </Step>
            )}

            {step === 3 && (
              <Step
                title="Now the important part — food."
                subtitle="This shapes every recipe you'll be shown. Getting it right here saves you filtering later."
              >
                <Field label="Proteins you like">
                  <ChipRow
                    options={PROTEINS}
                    selected={state.lovedIngredients}
                    onToggle={(value) => toggle("lovedIngredients", value)}
                  />
                </Field>

                <Field label="Cuisines you gravitate to">
                  <ChipRow
                    options={CUISINES}
                    selected={state.preferredCuisines}
                    onToggle={(value) => toggle("preferredCuisines", value)}
                  />
                </Field>

                <Field label="What do you cook with?">
                  <ChipRow
                    options={EQUIPMENT.map((e) => e.label)}
                    selected={state.preferredEquipment.map(
                      (v) => EQUIPMENT.find((e) => e.value === v)?.label ?? v,
                    )}
                    onToggle={(label) => {
                      const value = EQUIPMENT.find((e) => e.label === label)?.value ?? label;
                      toggle("preferredEquipment", value);
                    }}
                  />
                </Field>

                <Field
                  label="Anything you won't eat?"
                  hint="Enforced everywhere — filters, the planner and the AI tools all respect it."
                >
                  <ChipRow
                    options={["Fish", "Shellfish", "Pork", "Lamb", "Mushrooms", "Olives", "Coriander", "Blue cheese"]}
                    selected={state.dislikedIngredients}
                    onToggle={(value) => toggle("dislikedIngredients", value)}
                  />
                </Field>

                {/* The "no fish except hake" case, made first-class rather than
                    forcing the user to choose between two wrong options. */}
                {state.dislikedIngredients.includes("Fish") && (
                  <Field
                    label="Any fish you do like?"
                    hint="These stay visible even though fish is excluded."
                  >
                    <ChipRow
                      options={["Hake", "Salmon", "Cod", "Tuna", "Prawns"]}
                      selected={state.allowedExceptions}
                      onToggle={(value) =>
                        setState((current) => ({
                          ...current,
                          allowedExceptions: current.allowedExceptions.includes(value)
                            ? current.allowedExceptions.filter((v) => v !== value)
                            : [...current.allowedExceptions, value],
                        }))
                      }
                    />
                  </Field>
                )}
              </Step>
            )}

            {step === 4 && (
              <Step
                title="Here's where that lands."
                subtitle="Recommendations, not rules. You can adjust any of it in the coach at any time."
              >
                <div className="rounded-2xl border border-border bg-card p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                    Daily target
                  </p>
                  <p className="mb-4 text-[36px] font-semibold leading-none tracking-[-0.025em]">
                    {preview.calories.toLocaleString()}
                    <span className="ml-1.5 text-[14px] font-normal text-muted-foreground">kcal</span>
                  </p>

                  <div className="grid grid-cols-4 gap-2">
                    {([
                      ["protein", preview.proteinG],
                      ["carbs", preview.carbsG],
                      ["fat", preview.fatG],
                      ["fiber", preview.fiberG],
                    ] as const).map(([key, grams]) => (
                      <div key={key} className="rounded-xl bg-surface-sunken p-2.5 text-center">
                        <span
                          className="mx-auto mb-1 block size-2 rounded-full"
                          style={{ backgroundColor: MACROS[key].color }}
                          aria-hidden
                        />
                        <span className="block text-[15px] font-semibold tabular">{grams}g</span>
                        <span className="block text-[10.5px] capitalize text-subtle-foreground">
                          {MACROS[key].shortLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <ul className="space-y-2">
                  {preview.rationale.map((line) => (
                    <li
                      key={line}
                      className="flex gap-2 text-[12.5px] leading-relaxed text-muted-foreground"
                    >
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-border-strong" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </Step>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer
        className="fixed inset-x-0 bottom-0 border-t border-border px-5 py-4 glass"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-xl gap-2">
          {step > 0 && (
            <Button variant="outline" size="lg" onClick={() => go(step - 1)}>
              <ArrowLeft /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button size="lg" className="flex-1" onClick={() => go(step + 1)}>
              Continue <ArrowRight />
            </Button>
          ) : (
            <Button size="lg" className="flex-1" disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />}
              {saving ? "Setting up…" : "Start cooking"}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

function Step({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-serif-display text-[28px] leading-tight tracking-display text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
        )}
      </div>
      <div className="space-y-5">{children}</div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-[11.5px] leading-relaxed text-subtle-foreground">{hint}</p>}
    </div>
  );
}

function Choice({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-xl border px-4 py-3 transition-all active:scale-[0.98]",
        active
          ? "border-transparent bg-primary text-primary-foreground"
          : "border-border bg-card hover:border-border-strong",
        className,
      )}
    >
      {children}
    </button>
  );
}

function ChipRow({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            aria-pressed={active}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-all active:scale-[0.97]",
              active
                ? "border-transparent bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
