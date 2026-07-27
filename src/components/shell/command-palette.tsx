"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { ChefHat, CornerDownLeft, Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { NAV_ITEMS } from "@/lib/navigation";

export interface RecipeIndexEntry {
  id: string;
  slug: string;
  title: string;
  cuisine: string;
  kcal: number;
  proteinG: number;
}

/**
 * ⌘K palette — the fastest path to anywhere.
 *
 * Also hosts the `g`-prefixed go-to shortcuts (g then r for recipes), which is
 * where power users end up living. The shortcut handler deliberately ignores
 * keystrokes while an input is focused: nothing is more irritating than typing
 * "gr" into a search box and being navigated away.
 */
export function CommandPalette({
  open,
  onOpenChange,
  recipes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipes: RecipeIndexEntry[];
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
      );
    };

    let awaitingGoTo = false;
    let goToTimer: ReturnType<typeof setTimeout> | undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
        return;
      }

      if (open || isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "/") {
        event.preventDefault();
        onOpenChange(true);
        return;
      }

      if (awaitingGoTo) {
        const match = NAV_ITEMS.find((item) => item.shortcut === event.key.toLowerCase());
        awaitingGoTo = false;
        clearTimeout(goToTimer);
        if (match) {
          event.preventDefault();
          router.push(match.href);
        }
        return;
      }

      if (event.key.toLowerCase() === "g") {
        awaitingGoTo = true;
        // A chord that never expires would swallow the next unrelated keypress.
        goToTimer = setTimeout(() => {
          awaitingGoTo = false;
        }, 1200);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(goToTimer);
    };
  }, [open, onOpenChange, router]);

  const go = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      setQuery("");
      router.push(href);
    },
    [onOpenChange, router],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="top-[20%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">Search Mise</DialogTitle>
        <Command
          shouldFilter
          // Recipe titles are the thing people type, so weight them above the
          // cuisine/keyword fields that also feed the filter.
          className="[&_[cmdk-group-heading]]:px-4 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle-foreground"
        >
          <div className="flex items-center gap-2.5 border-b border-border px-4">
            <Search className="size-4 shrink-0 text-subtle-foreground" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Search recipes, or jump to a section…"
              className="h-12 w-full bg-transparent text-[14px] outline-none placeholder:text-subtle-foreground"
            />
          </div>

          <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
            <Command.Empty className="px-4 py-10 text-center text-[13px] text-muted-foreground">
              Nothing matches “{query}”.
            </Command.Empty>

            <Command.Group heading="Go to">
              {NAV_ITEMS.map((item) => (
                <Item key={item.href} onSelect={() => go(item.href)}>
                  <item.icon className="size-4 text-muted-foreground" />
                  <span>{item.label}</span>
                  <kbd className="ml-auto font-mono text-[10px] text-subtle-foreground">
                    g {item.shortcut}
                  </kbd>
                </Item>
              ))}
            </Command.Group>

            {recipes.length > 0 && (
              <Command.Group heading="Recipes">
                {recipes.map((recipe) => (
                  <Item
                    key={recipe.id}
                    value={`${recipe.title} ${recipe.cuisine}`}
                    onSelect={() => go(`/recipes/${recipe.slug}`)}
                  >
                    <ChefHat className="size-4 text-muted-foreground" />
                    <span className="truncate">{recipe.title}</span>
                    <span className="ml-auto shrink-0 pl-3 text-[11px] text-subtle-foreground tabular">
                      {Math.round(recipe.kcal)} kcal · {Math.round(recipe.proteinG)}g P
                    </span>
                  </Item>
                ))}
              </Command.Group>
            )}
          </Command.List>

          <div className="flex items-center gap-3 border-t border-border px-4 py-2 text-[11px] text-subtle-foreground">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="size-3" /> to open
            </span>
            <span>↑↓ to navigate</span>
            <span className="ml-auto">esc to close</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function Item({
  children,
  onSelect,
  value,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  value?: string;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] outline-none data-[selected=true]:bg-accent"
    >
      {children}
    </Command.Item>
  );
}
