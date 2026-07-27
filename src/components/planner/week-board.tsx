"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn, formatKcal, round } from "@/lib/utils";
import {
  MEAL_SLOTS,
  SLOT_LABELS,
  addDays,
  fromDateKey,
  isToday,
  toDateKey,
  type MealSlotKey,
} from "@/lib/dates";
import type { MacroSet } from "@/lib/nutrition/macros";
import type { PlanEntryView } from "@/server/queries/planner";
import { MacroBar } from "@/components/charts/macro-bar";
import { RecipeImage } from "@/components/recipes/recipe-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RecipePickerDialog, type PickerRecipe } from "./recipe-picker-dialog";
import {
  addToPlan,
  clearDay,
  duplicateDay,
  movePlanEntry,
  removePlanEntry,
  toggleEaten,
} from "@/server/actions/planner";

interface DayColumn {
  key: string;
  totals: MacroSet | null;
}

export function WeekBoard({
  weekStartKey,
  days,
  entries,
  weekTotals,
  target,
  recipeOptions,
}: {
  weekStartKey: string;
  days: DayColumn[];
  entries: PlanEntryView[];
  weekTotals: MacroSet;
  target: { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number } | null;
  recipeOptions: PickerRecipe[];
}) {
  const router = useRouter();
  const [dragging, setDragging] = React.useState<PlanEntryView | null>(null);
  const [picker, setPicker] = React.useState<{ dateKey: string; slot: MealSlotKey } | null>(null);

  // Local mirror so drag-and-drop feels instant. The server action revalidates
  // afterwards, which reconciles anything that went wrong.
  const [localEntries, setLocalEntries] = React.useState(entries);
  React.useEffect(() => setLocalEntries(entries), [entries]);

  const sensors = useSensors(
    // An 8px activation distance means a tap on a card still navigates rather
    // than being swallowed as a micro-drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const byCell = React.useMemo(() => {
    const map = new Map<string, PlanEntryView[]>();
    for (const entry of localEntries) {
      const key = `${entry.dateKey}|${entry.slot}`;
      const bucket = map.get(key);
      if (bucket) bucket.push(entry);
      else map.set(key, [entry]);
    }
    return map;
  }, [localEntries]);

  const handleDragEnd = async (event: DragEndEvent) => {
    setDragging(null);
    const entryId = String(event.active.id);
    const over = event.over?.id ? String(event.over.id) : null;
    if (!over) return;

    const [dateKey, slot] = over.split("|") as [string, MealSlotKey];
    const entry = localEntries.find((e) => e.id === entryId);
    if (!entry || (entry.dateKey === dateKey && entry.slot === slot)) return;

    setLocalEntries((current) =>
      current.map((e) => (e.id === entryId ? { ...e, dateKey, slot } : e)),
    );

    const result = await movePlanEntry(entryId, dateKey, slot);
    if (result.error) {
      setLocalEntries(entries);
      toast.error(result.error);
    }
  };

  const previousWeek = toDateKey(addDays(fromDateKey(weekStartKey), -7));
  const nextWeek = toDateKey(addDays(fromDateKey(weekStartKey), 7));

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon-sm" aria-label="Previous week">
            <Link href={`/planner?week=${previousWeek}`}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/planner">This week</Link>
          </Button>
          <Button asChild variant="outline" size="icon-sm" aria-label="Next week">
            <Link href={`/planner?week=${nextWeek}`}>
              <ChevronRight />
            </Link>
          </Button>
        </div>

        <WeekSummary totals={weekTotals} target={target} />
      </div>

      <DndContext
        sensors={sensors}
        onDragStart={(event: DragStartEvent) =>
          setDragging(localEntries.find((e) => e.id === String(event.active.id)) ?? null)
        }
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        {/* Horizontal scroll on mobile keeps all seven days reachable without
            collapsing the week into a list, which loses the week-at-a-glance
            comparison that is the whole reason to look at a planner. */}
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          <div className="grid min-w-[54rem] grid-cols-7 gap-2.5">
            {days.map((day) => (
              <DayHeader key={day.key} day={day} target={target} />
            ))}

            {MEAL_SLOTS.map((slot) => (
              <React.Fragment key={slot}>
                {days.map((day) => (
                  <SlotCell
                    key={`${day.key}-${slot}`}
                    dateKey={day.key}
                    slot={slot}
                    entries={byCell.get(`${day.key}|${slot}`) ?? []}
                    onAdd={() => setPicker({ dateKey: day.key, slot })}
                    onRemove={async (id) => {
                      setLocalEntries((c) => c.filter((e) => e.id !== id));
                      await removePlanEntry(id);
                    }}
                    onToggleEaten={async (id) => {
                      setLocalEntries((c) =>
                        c.map((e) => (e.id === id ? { ...e, eaten: !e.eaten } : e)),
                      );
                      await toggleEaten(id);
                    }}
                  />
                ))}
              </React.Fragment>
            ))}

            {days.map((day) => (
              <DayActions key={`${day.key}-actions`} dateKey={day.key} onDone={() => router.refresh()} />
            ))}
          </div>
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22,1,0.36,1)" }}>
          {dragging && (
            <div className="w-40 rotate-2 rounded-xl border border-border bg-card p-2 shadow-elevation-high">
              <p className="line-clamp-2 text-[11.5px] font-medium leading-snug">
                {dragging.recipe?.title ?? dragging.customTitle}
              </p>
            </div>
          )}
        </DragOverlay>
      </DndContext>

      <RecipePickerDialog
        open={picker !== null}
        onOpenChange={(open) => !open && setPicker(null)}
        recipes={recipeOptions}
        slot={picker?.slot}
        onSelect={async (recipeId) => {
          if (!picker) return;
          await addToPlan({ recipeId, dateKey: picker.dateKey, slot: picker.slot });
          setPicker(null);
          router.refresh();
        }}
      />
    </>
  );
}

function DayHeader({
  day,
  target,
}: {
  day: DayColumn;
  target: { calories: number } | null;
}) {
  const date = fromDateKey(day.key);
  const today = isToday(date);
  const kcal = day.totals?.kcal ?? 0;
  const pct = target ? Math.min(100, (kcal / target.calories) * 100) : 0;

  return (
    <div className={cn("space-y-1.5 pb-1", today && "relative")}>
      <div className="flex items-baseline justify-between">
        <span
          className={cn(
            "text-[12px] font-semibold",
            today ? "text-primary" : "text-muted-foreground",
          )}
        >
          {date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
        </span>
        <span className={cn("text-[11px] tabular", today ? "text-primary" : "text-subtle-foreground")}>
          {date.getUTCDate()}
        </span>
      </div>

      <div className="h-1 overflow-hidden rounded-full bg-surface-sunken">
        <motion.div
          className={cn(
            "h-full rounded-full",
            target && kcal > target.calories * 1.08 ? "bg-[var(--warning)]" : "bg-primary",
          )}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <p className="text-[10.5px] text-subtle-foreground tabular">
        {kcal > 0 ? `${formatKcal(kcal)} kcal` : "—"}
      </p>
    </div>
  );
}

function SlotCell({
  dateKey,
  slot,
  entries,
  onAdd,
  onRemove,
  onToggleEaten,
}: {
  dateKey: string;
  slot: MealSlotKey;
  entries: PlanEntryView[];
  onAdd: () => void;
  onRemove: (id: string) => void;
  onToggleEaten: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${dateKey}|${slot}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-24 space-y-1.5 rounded-xl border border-dashed p-1.5 transition-colors duration-150",
        isOver ? "border-primary bg-primary-soft" : "border-border bg-surface-sunken/50",
      )}
    >
      <p className="px-1 text-[9.5px] font-semibold uppercase tracking-wider text-subtle-foreground">
        {SLOT_LABELS[slot]}
      </p>

      {entries.map((entry) => (
        <PlanCard
          key={entry.id}
          entry={entry}
          onRemove={() => onRemove(entry.id)}
          onToggleEaten={() => onToggleEaten(entry.id)}
        />
      ))}

      <button
        type="button"
        onClick={onAdd}
        className="flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] text-subtle-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Plus className="size-3" /> Add
      </button>
    </div>
  );
}

function PlanCard({
  entry,
  onRemove,
  onToggleEaten,
}: {
  entry: PlanEntryView;
  onRemove: () => void;
  onToggleEaten: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: entry.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn(
        "group relative overflow-hidden rounded-lg border border-border bg-card transition-opacity",
        isDragging && "opacity-30",
        entry.eaten && "border-[color-mix(in_oklch,var(--success)_35%,var(--border))]",
      )}
    >
      <div className="flex items-start gap-1.5 p-1.5">
        <button
          {...attributes}
          {...listeners}
          className="mt-0.5 cursor-grab touch-none text-subtle-foreground opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
          aria-label="Drag to move"
        >
          <GripVertical className="size-3" />
        </button>

        <div className="min-w-0 flex-1">
          {entry.recipe ? (
            <Link
              href={`/recipes/${entry.recipe.slug}`}
              className="line-clamp-2 text-[11px] font-medium leading-snug hover:underline"
            >
              {entry.recipe.title}
            </Link>
          ) : (
            <span className="line-clamp-2 text-[11px] font-medium leading-snug">
              {entry.customTitle}
            </span>
          )}

          <p className="mt-0.5 text-[10px] text-subtle-foreground tabular">
            {formatKcal(entry.macros.kcal)} · {round(entry.macros.proteinG)}g P
            {entry.servings !== 1 && ` · ${entry.servings}×`}
          </p>
        </div>
      </div>

      <div className="absolute right-1 top-1 flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          onClick={onToggleEaten}
          aria-label={entry.eaten ? "Mark as not eaten" : "Mark as eaten"}
          className={cn(
            "flex size-5 items-center justify-center rounded bg-card/90 backdrop-blur transition-colors",
            entry.eaten ? "text-[var(--success)]" : "text-subtle-foreground hover:text-foreground",
          )}
        >
          <Check className="size-3" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove from plan"
          className="flex size-5 items-center justify-center rounded bg-card/90 text-subtle-foreground backdrop-blur transition-colors hover:text-destructive"
        >
          <X className="size-3" />
        </button>
      </div>

      {entry.eaten && (
        <div className="absolute inset-y-0 left-0 w-0.5 bg-[var(--success)]" aria-hidden />
      )}
    </div>
  );
}

function DayActions({ dateKey, onDone }: { dateKey: string; onDone: () => void }) {
  return (
    <div className="flex justify-center pt-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="xs" className="text-subtle-foreground">
            •••
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center">
          <DropdownMenuItem
            onSelect={async () => {
              const result = await duplicateDay(dateKey, toDateKey(addDays(fromDateKey(dateKey), 1)));
              if (result.error) toast.error(result.error);
              else toast.success(`Copied ${result.copied} meals to tomorrow`);
              onDone();
            }}
          >
            <Copy /> Copy to tomorrow
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={async () => {
              const result = await duplicateDay(dateKey, toDateKey(addDays(fromDateKey(dateKey), 7)));
              if (result.error) toast.error(result.error);
              else toast.success("Copied to next week");
              onDone();
            }}
          >
            <Copy /> Copy to next week
          </DropdownMenuItem>
          <DropdownMenuItem
            destructive
            onSelect={async () => {
              await clearDay(dateKey);
              toast.success("Day cleared");
              onDone();
            }}
          >
            <Trash2 /> Clear day
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function WeekSummary({
  totals,
  target,
}: {
  totals: MacroSet;
  target: { calories: number; proteinG: number } | null;
}) {
  const weeklyTargetKcal = target ? target.calories * 7 : null;

  return (
    <div className="flex items-center gap-4">
      <div className="hidden sm:block sm:w-44">
        <MacroBar
          proteinG={totals.proteinG}
          carbsG={totals.carbsG}
          fatG={totals.fatG}
          height={6}
          showValues={false}
        />
      </div>
      <div className="text-right">
        <p className="text-[12.5px] font-medium tabular">
          {formatKcal(totals.kcal)}
          {weeklyTargetKcal && (
            <span className="font-normal text-subtle-foreground">
              {" "}
              / {formatKcal(weeklyTargetKcal)} kcal
            </span>
          )}
        </p>
        <p className="text-[11px] text-subtle-foreground tabular">
          {round(totals.proteinG)}g protein this week
        </p>
      </div>
    </div>
  );
}
