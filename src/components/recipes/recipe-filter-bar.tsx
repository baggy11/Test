"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Heart, Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const QUICK_FILTERS: Array<{ label: string; param: string; value: string }> = [
  { label: "High protein", param: "tags", value: "high-protein" },
  { label: "Under 30 min", param: "tags", value: "under-30" },
  { label: "Air fryer", param: "equipment", value: "air-fryer" },
  { label: "Thermomix", param: "equipment", value: "thermomix" },
  { label: "Meal prep", param: "tags", value: "meal-prep" },
  { label: "Comfort food", param: "tags", value: "comfort-food" },
  { label: "High volume", param: "tags", value: "high-volume" },
  { label: "Vegetarian", param: "tags", value: "vegetarian" },
  { label: "Freezer", param: "tags", value: "freezer" },
  { label: "Protein dessert", param: "tags", value: "protein-dessert" },
];

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack", "dessert", "sauce"];

export function RecipeFilterBar({
  cuisines,
  maxKcal,
  maxProtein,
}: {
  cuisines: Array<{ value: string; count: number }>;
  maxKcal: number;
  maxProtein: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [query, setQuery] = React.useState(searchParams.get("q") ?? "");

  const setParams = React.useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      mutate(params);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Debounced search: typing shouldn't push a history entry per keystroke, and
  // 250ms is under the threshold where a filter feels laggy.
  React.useEffect(() => {
    const current = searchParams.get("q") ?? "";
    if (query === current) return;

    const timer = setTimeout(() => {
      setParams((params) => {
        if (query) params.set("q", query);
        else params.delete("q");
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [query, searchParams, setParams]);

  const toggleListParam = (param: string, value: string) => {
    setParams((params) => {
      const current = (params.get(param) ?? "").split(",").filter(Boolean);
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      if (next.length > 0) params.set(param, next.join(","));
      else params.delete(param);
    });
  };

  const isActive = (param: string, value: string) =>
    (searchParams.get(param) ?? "").split(",").includes(value);

  const activeCount = ["meal", "tags", "cuisine", "equipment", "maxKcal", "minProtein", "maxTime", "fav"]
    .filter((key) => searchParams.get(key))
    .length;

  const favActive = searchParams.get("fav") === "1";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search recipes, or an ingredient you have…"
            className="pl-9"
            aria-label="Search recipes"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-subtle-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <Button
          variant={favActive ? "soft" : "outline"}
          size="icon"
          aria-label="Show favourites only"
          aria-pressed={favActive}
          onClick={() =>
            setParams((params) => {
              if (favActive) params.delete("fav");
              else params.set("fav", "1");
            })
          }
        >
          <Heart className={cn(favActive && "fill-current")} />
        </Button>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More filters" className="relative">
              <SlidersHorizontal />
              {activeCount > 0 && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
                  {activeCount}
                </span>
              )}
            </Button>
          </SheetTrigger>

          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>

            <div className="space-y-6 pt-2">
              <FilterGroup label="Meal">
                <div className="flex flex-wrap gap-1.5">
                  {MEAL_TYPES.map((meal) => (
                    <Chip
                      key={meal}
                      active={isActive("meal", meal)}
                      onClick={() => toggleListParam("meal", meal)}
                    >
                      {meal}
                    </Chip>
                  ))}
                </div>
              </FilterGroup>

              <FilterGroup label="Cuisine">
                <div className="flex flex-wrap gap-1.5">
                  {cuisines.map((cuisine) => (
                    <Chip
                      key={cuisine.value}
                      active={isActive("cuisine", cuisine.value)}
                      onClick={() => toggleListParam("cuisine", cuisine.value)}
                    >
                      {cuisine.value}
                      <span className="ml-1 opacity-50">{cuisine.count}</span>
                    </Chip>
                  ))}
                </div>
              </FilterGroup>

              <RangeFilter
                label="Maximum calories"
                param="maxKcal"
                unit="kcal"
                min={200}
                max={maxKcal}
                step={25}
                searchParams={searchParams}
                setParams={setParams}
              />

              <RangeFilter
                label="Minimum protein"
                param="minProtein"
                unit="g"
                min={10}
                max={maxProtein}
                step={5}
                searchParams={searchParams}
                setParams={setParams}
              />

              <RangeFilter
                label="Maximum total time"
                param="maxTime"
                unit="min"
                min={10}
                max={120}
                step={5}
                searchParams={searchParams}
                setParams={setParams}
              />

              <FilterGroup label="Sort by">
                <Select
                  value={searchParams.get("sort") ?? "relevant"}
                  onValueChange={(value) =>
                    setParams((params) => {
                      if (value === "relevant") params.delete("sort");
                      else params.set("sort", value);
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="relevant">Best for you</SelectItem>
                    <SelectItem value="protein-desc">Most protein</SelectItem>
                    <SelectItem value="kcal-asc">Fewest calories</SelectItem>
                    <SelectItem value="quickest">Quickest</SelectItem>
                    <SelectItem value="recent">Recently added</SelectItem>
                    <SelectItem value="title">A–Z</SelectItem>
                  </SelectContent>
                </Select>
              </FilterGroup>

              {activeCount > 0 && (
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => router.replace(pathname, { scroll: false })}
                >
                  Clear all filters
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Horizontal rail of the filters people reach for constantly. */}
      <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {QUICK_FILTERS.map((filter) => (
          <Chip
            key={`${filter.param}-${filter.value}`}
            active={isActive(filter.param, filter.value)}
            onClick={() => toggleListParam(filter.param, filter.value)}
            className="shrink-0"
          >
            {filter.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <Label className="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function Chip({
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
        "rounded-full border px-3 py-1.5 text-[12.5px] font-medium capitalize transition-all duration-200 active:scale-[0.97]",
        active
          ? "border-transparent bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

function RangeFilter({
  label,
  param,
  unit,
  min,
  max,
  step,
  searchParams,
  setParams,
}: {
  label: string;
  param: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  searchParams: URLSearchParams;
  setParams: (mutate: (params: URLSearchParams) => void) => void;
}) {
  const raw = searchParams.get(param);
  const value = raw ? Number(raw) : max;
  const [local, setLocal] = React.useState(value);

  React.useEffect(() => setLocal(value), [value]);

  return (
    <FilterGroup label={label}>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-medium tabular">
            {local >= max ? "Any" : `${local} ${unit}`}
          </span>
          {raw && (
            <button
              type="button"
              onClick={() => setParams((params) => params.delete(param))}
              className="text-[11.5px] text-subtle-foreground hover:text-foreground"
            >
              Reset
            </button>
          )}
        </div>
        <Slider
          value={[local]}
          min={min}
          max={max}
          step={step}
          onValueChange={([next]) => setLocal(next ?? max)}
          // Commit on release rather than on every drag frame — otherwise a
          // single drag fires dozens of navigations.
          onValueCommit={([next]) =>
            setParams((params) => {
              if (next === undefined || next >= max) params.delete(param);
              else params.set(param, String(next));
            })
          }
        />
      </div>
    </FilterGroup>
  );
}
