"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { cn, formatQuantity } from "@/lib/utils";
import { formatUnit, type Unit } from "@/lib/units";
import { scaleQuantity } from "@/lib/nutrition/recipe";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { logCooked } from "@/server/actions/recipes";
import { toast } from "sonner";
import type { RecipeDetail } from "@/server/queries/recipes";

/**
 * Full-screen cook mode.
 *
 * Designed for a phone propped against a jar, two metres away, with wet hands:
 * one step at a time, very large type, enormous tap targets, and a wake lock so
 * the screen doesn't sleep mid-recipe. Swipe left and right move between steps.
 */
export function CookMode({
  open,
  onOpenChange,
  recipe,
  servings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipe: RecipeDetail;
  servings: number;
}) {
  const [index, setIndex] = React.useState(0);
  const step = recipe.steps[index];
  const factor = servings / recipe.servings;

  // Keep the screen awake. Not supported everywhere, and failure is harmless —
  // the recipe still works, the screen just dims like any other page.
  React.useEffect(() => {
    if (!open) return;
    let sentinel: WakeLockSentinel | undefined;
    let cancelled = false;

    navigator.wakeLock
      ?.request("screen")
      .then((lock) => {
        if (cancelled) void lock.release();
        else sentinel = lock;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      void sentinel?.release().catch(() => {});
    };
  }, [open]);

  React.useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const next = React.useCallback(
    () => setIndex((i) => Math.min(recipe.steps.length - 1, i + 1)),
    [recipe.steps.length],
  );
  const previous = React.useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === " ") { event.preventDefault(); next(); }
      if (event.key === "ArrowLeft") previous();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, next, previous]);

  if (!step) return null;

  const isLast = index === recipe.steps.length - 1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        size="xl"
        className="flex h-[100dvh] max-h-none w-screen max-w-none flex-col rounded-none border-0 p-0 sm:h-[92dvh] sm:max-w-3xl sm:rounded-3xl"
      >
        <DialogTitle className="sr-only">Cooking {recipe.title}</DialogTitle>

        <header className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <p className="truncate font-serif-display text-[15px]">{recipe.title}</p>
            <p className="text-[11.5px] text-subtle-foreground tabular">
              Step {index + 1} of {recipe.steps.length}
              {factor !== 1 && ` · scaled for ${servings}`}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} aria-label="Exit cook mode">
            <X />
          </Button>
        </header>

        <div className="h-0.5 w-full bg-surface-sunken">
          <motion.div
            className="h-full bg-primary"
            animate={{ width: `${((index + 1) / recipe.steps.length) * 100}%` }}
            transition={{ type: "spring", stiffness: 200, damping: 30 }}
          />
        </div>

        <motion.div
          className="flex-1 overflow-y-auto"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.12}
          onDragEnd={(_, info) => {
            if (info.offset.x < -60) next();
            if (info.offset.x > 60) previous();
          }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6 px-6 py-8 sm:px-10"
            >
              <p className="text-pretty text-[clamp(1.25rem,3vw,1.75rem)] font-medium leading-[1.4] tracking-[-0.015em]">
                {step.text}
              </p>

              {step.timerSeconds && step.timerSeconds >= 45 && (
                <KitchenTimer seconds={step.timerSeconds} />
              )}

              {index === 0 && (
                <div className="rounded-2xl border border-border bg-surface-sunken p-4">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                    You&rsquo;ll need
                  </p>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {recipe.ingredients.map((item) => {
                      const quantity = scaleQuantity(item.quantity, factor, item.ingredient.category);
                      return (
                        <li key={item.id} className="text-[13.5px] text-muted-foreground">
                          <span className="font-medium text-foreground tabular">
                            {formatQuantity(quantity)}
                            {formatUnit(item.unit as Unit, quantity) &&
                              ` ${formatUnit(item.unit as Unit, quantity)}`}
                          </span>{" "}
                          {item.ingredient.name.toLowerCase()}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        <footer
          className="flex items-center gap-3 border-t border-border px-5 py-4"
          style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          <Button variant="outline" size="lg" onClick={previous} disabled={index === 0} className="flex-1">
            <ChevronLeft /> Back
          </Button>

          {isLast ? (
            <Button
              size="lg"
              className="flex-[2]"
              onClick={async () => {
                await logCooked(recipe.id);
                toast.success("Nice one", { description: "Added to your recently cooked." });
                onOpenChange(false);
              }}
            >
              <Check /> Done
            </Button>
          ) : (
            <Button size="lg" onClick={next} className="flex-[2]">
              Next <ChevronRight />
            </Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}

/** Inline countdown for steps that have a duration. */
function KitchenTimer({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = React.useState(seconds);
  const [running, setRunning] = React.useState(false);

  React.useEffect(() => {
    setRemaining(seconds);
    setRunning(false);
  }, [seconds]);

  React.useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          clearInterval(id);
          setRunning(false);
          // A short beep via WebAudio — no asset to load, works offline.
          try {
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
            osc.start();
            osc.stop(ctx.currentTime + 1.2);
          } catch {
            // Autoplay policy may block this; the visual state still changes.
          }
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const minutes = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const done = remaining === 0;

  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-2xl border p-4 transition-colors",
        done ? "border-primary bg-primary-soft" : "border-border bg-card",
      )}
    >
      <span className="text-[32px] font-semibold leading-none tracking-[-0.02em] tabular">
        {minutes}:{String(secs).padStart(2, "0")}
      </span>

      <div className="ml-auto flex gap-2">
        <Button
          variant={running ? "outline" : "default"}
          size="sm"
          onClick={() => setRunning(!running)}
          disabled={done}
        >
          {running ? <Pause /> : <Play />}
          {running ? "Pause" : "Start"}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => {
            setRemaining(seconds);
            setRunning(false);
          }}
          aria-label="Reset timer"
        >
          <RotateCcw />
        </Button>
      </div>
    </div>
  );
}
