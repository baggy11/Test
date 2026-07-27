/**
 * Macro metadata — the single source of truth for how each macronutrient is
 * named, coloured and converted to energy.
 *
 * The colours reference CSS custom properties rather than literal hex, so the
 * light/dark values validated in globals.css stay authoritative. See PLAN.md §5.
 */

export type MacroKey = "protein" | "carbs" | "fat" | "fiber";

export interface MacroMeta {
  key: MacroKey;
  label: string;
  shortLabel: string;
  /** Atwater factor — kcal per gram. */
  kcalPerGram: number;
  color: string;
}

export const MACROS: Record<MacroKey, MacroMeta> = {
  protein: {
    key: "protein",
    label: "Protein",
    shortLabel: "protein",
    kcalPerGram: 4,
    color: "var(--macro-protein)",
  },
  carbs: {
    key: "carbs",
    label: "Carbohydrate",
    shortLabel: "carbs",
    kcalPerGram: 4,
    color: "var(--macro-carbs)",
  },
  fat: {
    key: "fat",
    label: "Fat",
    shortLabel: "fat",
    kcalPerGram: 9,
    color: "var(--macro-fat)",
  },
  // Fibre is a carbohydrate subset. It is tracked and targeted, but never
  // added into an energy total — that would double-count it against carbs.
  fiber: {
    key: "fiber",
    label: "Fibre",
    shortLabel: "fibre",
    kcalPerGram: 0,
    color: "var(--macro-fiber)",
  },
};

export const MACRO_ORDER: MacroKey[] = ["protein", "carbs", "fat", "fiber"];

export interface MacroSet {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export const ZERO_MACROS: MacroSet = {
  kcal: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
};

export function addMacros(a: MacroSet, b: MacroSet): MacroSet {
  return {
    kcal: a.kcal + b.kcal,
    proteinG: a.proteinG + b.proteinG,
    carbsG: a.carbsG + b.carbsG,
    fatG: a.fatG + b.fatG,
    fiberG: a.fiberG + b.fiberG,
  };
}

export function scaleMacros(m: MacroSet, factor: number): MacroSet {
  return {
    kcal: m.kcal * factor,
    proteinG: m.proteinG * factor,
    carbsG: m.carbsG * factor,
    fatG: m.fatG * factor,
    fiberG: m.fiberG * factor,
  };
}

export function sumMacros(sets: MacroSet[]): MacroSet {
  return sets.reduce(addMacros, ZERO_MACROS);
}

/**
 * Energy implied by the macro grams, via Atwater factors.
 *
 * Kept separate from the stored `kcal` on purpose: imported and hand-entered
 * recipes routinely disagree with their own macros, and we want to surface that
 * discrepancy rather than silently trust either number.
 */
export function kcalFromMacros(m: Pick<MacroSet, "proteinG" | "carbsG" | "fatG">): number {
  return m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9;
}

/** Share of total energy contributed by each macro, as percentages summing to 100. */
export function energySplit(m: Pick<MacroSet, "proteinG" | "carbsG" | "fatG">) {
  const protein = m.proteinG * 4;
  const carbs = m.carbsG * 4;
  const fat = m.fatG * 9;
  const total = protein + carbs + fat;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return {
    protein: (protein / total) * 100,
    carbs: (carbs / total) * 100,
    fat: (fat / total) * 100,
  };
}
