"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Check, Download, Info, Plus, Refrigerator, Share2, X } from "lucide-react";
import { cn, formatCurrency, formatQuantity } from "@/lib/utils";
import { AISLE_LABELS, type AisleCategory } from "@/lib/units/merge";
import { formatUnit, type Unit } from "@/lib/units";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  addListItem,
  archiveList,
  removeListItem,
  stockPantryFromList,
  toggleListItem,
} from "@/server/actions/groceries";

interface ListItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: AisleCategory;
  checked: boolean;
  estCost: number | null;
  pantryOffset: number;
  sourceRecipes: Array<{ recipeId: string; recipeTitle: string; servings: number }>;
}

export function ShoppingListView({
  listId,
  groups,
  archived,
}: {
  listId: string;
  groups: Array<{ category: AisleCategory; label: string; items: ListItem[] }>;
  archived: boolean;
}) {
  const router = useRouter();
  const [checkedIds, setCheckedIds] = React.useState<Set<string>>(
    () => new Set(groups.flatMap((g) => g.items.filter((i) => i.checked).map((i) => i.id))),
  );
  const [newItem, setNewItem] = React.useState("");

  const allItems = groups.flatMap((g) => g.items);
  const total = allItems.length;
  const done = allItems.filter((i) => checkedIds.has(i.id)).length;
  const estCost = allItems.reduce((sum, i) => sum + (i.estCost ?? 0), 0);
  const remainingCost = allItems
    .filter((i) => !checkedIds.has(i.id))
    .reduce((sum, i) => sum + (i.estCost ?? 0), 0);

  const toggle = async (id: string) => {
    setCheckedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    await toggleListItem(id);
  };

  /** Plain-text export — the format that pastes into any notes or messaging app. */
  const asText = React.useCallback(() => {
    const lines: string[] = [];
    for (const group of groups) {
      lines.push(`${group.label.toUpperCase()}`);
      for (const item of group.items) {
        const unit = formatUnit(item.unit as Unit, item.quantity);
        lines.push(
          `  ${checkedIds.has(item.id) ? "[x]" : "[ ]"} ${formatQuantity(item.quantity)}${unit ? ` ${unit}` : ""} ${item.name}`,
        );
      }
      lines.push("");
    }
    return lines.join("\n").trim();
  }, [groups, checkedIds]);

  return (
    <div className="space-y-4">
      {/* ------------------------------- Summary --------------------------- */}
      <div className="sticky top-14 z-20 rounded-2xl border border-border p-4 glass lg:top-2">
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="text-[13px] font-medium tabular">
            {done} of {total} picked up
          </span>
          {estCost > 0 && (
            <span className="text-[12.5px] text-muted-foreground tabular">
              ≈ {formatCurrency(remainingCost)} left
              <span className="text-subtle-foreground"> of {formatCurrency(estCost)}</span>
            </span>
          )}
        </div>

        <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
          />
        </div>

        {estCost > 0 && (
          <p className="mt-2 text-[11px] text-subtle-foreground">
            Costs are rough retail estimates, not a real basket total.
          </p>
        )}
      </div>

      {/* -------------------------------- Aisles --------------------------- */}
      {groups.map((group) => (
        <section key={group.category} className="rounded-2xl border border-border bg-card">
          <h2 className="border-b border-border px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
            {AISLE_LABELS[group.category]}
          </h2>

          <ul className="divide-y divide-border/60">
            {group.items.map((item) => {
              const isChecked = checkedIds.has(item.id);
              const unit = formatUnit(item.unit as Unit, item.quantity);

              return (
                <li key={item.id} className="group/item flex items-center gap-3 px-4 py-2.5">
                  <Checkbox checked={isChecked} onCheckedChange={() => void toggle(item.id)} />

                  <div className={cn("min-w-0 flex-1 transition-opacity", isChecked && "opacity-40")}>
                    <p className={cn("text-[13.5px]", isChecked && "line-through")}>
                      <span className="font-medium tabular">
                        {formatQuantity(item.quantity)}
                        {unit ? ` ${unit}` : ""}
                      </span>{" "}
                      {item.name.toLowerCase()}
                    </p>
                    {item.pantryOffset > 0 && (
                      <p className="text-[11px] text-[var(--success)]">
                        {Math.round(item.pantryOffset)}g already in your pantry
                      </p>
                    )}
                  </div>

                  {item.sourceRecipes.length > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="shrink-0 rounded p-1 text-subtle-foreground opacity-0 transition-opacity hover:text-foreground group-hover/item:opacity-100 focus:opacity-100"
                          aria-label="Why is this on my list?"
                        >
                          <Info className="size-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-56">
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
                          Needed for
                        </p>
                        <ul className="space-y-1">
                          {item.sourceRecipes.map((source) => (
                            <li key={source.recipeId} className="text-[12.5px]">
                              {source.recipeTitle}
                              <span className="text-subtle-foreground"> · {source.servings}×</span>
                            </li>
                          ))}
                        </ul>
                      </PopoverContent>
                    </Popover>
                  )}

                  {item.estCost !== null && (
                    <span className="shrink-0 text-[11.5px] text-subtle-foreground tabular">
                      {formatCurrency(item.estCost)}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      await removeListItem(item.id);
                      router.refresh();
                    }}
                    className="shrink-0 rounded p-1 text-subtle-foreground opacity-0 transition-opacity hover:text-destructive group-hover/item:opacity-100 focus:opacity-100"
                    aria-label={`Remove ${item.name}`}
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {/* ------------------------------ Add item --------------------------- */}
      <form
        className="flex gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!newItem.trim()) return;
          const value = newItem;
          setNewItem("");
          const result = await addListItem(listId, value);
          if (result.error) toast.error(result.error);
          router.refresh();
        }}
      >
        <Input
          value={newItem}
          onChange={(event) => setNewItem(event.target.value)}
          placeholder="Add something else…"
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Add item">
          <Plus />
        </Button>
      </form>

      {/* ------------------------------- Actions --------------------------- */}
      <div className="grid gap-2 sm:grid-cols-3">
        <Button
          variant="outline"
          onClick={async () => {
            const text = asText();
            // Share sheet on mobile, clipboard everywhere else.
            if (navigator.share) {
              try {
                await navigator.share({ title: "Shopping list", text });
                return;
              } catch {
                // User dismissed the sheet — fall through to clipboard.
              }
            }
            await navigator.clipboard.writeText(text);
            toast.success("Copied to clipboard");
          }}
        >
          <Share2 /> Share
        </Button>

        <Button
          variant="outline"
          onClick={() => {
            const blob = new Blob([asText()], { type: "text/plain" });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = "shopping-list.txt";
            anchor.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Download /> Export
        </Button>

        <Button
          variant="outline"
          onClick={async () => {
            const result = await stockPantryFromList(listId);
            if (result.error) toast.error(result.error);
            else toast.success(`${result.added} items added to your pantry`);
            router.refresh();
          }}
        >
          <Refrigerator /> Stock pantry
        </Button>
      </div>

      {!archived && done === total && total > 0 && (
        <Button
          className="w-full"
          onClick={async () => {
            await archiveList(listId);
          }}
        >
          <Check /> Everything picked up — close this list
        </Button>
      )}

      {archived && (
        <p className="flex items-center justify-center gap-1.5 text-[12.5px] text-muted-foreground">
          <Archive className="size-3.5" /> This list is closed.
        </p>
      )}
    </div>
  );
}
