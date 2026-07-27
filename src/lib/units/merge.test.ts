import { describe, expect, it } from "vitest";
import { bestDisplayUnit, convert, parseUnit, toGrams } from "./index";
import { applyPantry, groupByAisle, mergeItems, normaliseName, type MergeableItem } from "./merge";

const chicken = {
  gramsPerUnit: { PIECE: 180 },
  defaultUnit: "GRAM" as const,
};
const garlic = {
  gramsPerUnit: { CLOVE: 5, PIECE: 45 },
  defaultUnit: "CLOVE" as const,
};
const oil = { densityGPerMl: 0.92, defaultUnit: "MILLILITRE" as const };
const rice = { gramsPerUnit: { CUP: 185 }, defaultUnit: "GRAM" as const };

describe("unit conversion", () => {
  it("converts mass units", () => {
    expect(toGrams(1, "KILOGRAM")).toBe(1000);
    expect(toGrams(1, "OUNCE")).toBeCloseTo(28.35, 2);
    expect(toGrams(1, "POUND")).toBeCloseTo(453.59, 2);
  });

  it("converts volume using density", () => {
    // 1 tbsp of oil is 15 ml at 0.92 g/ml.
    expect(toGrams(1, "TABLESPOON", oil)).toBeCloseTo(13.8, 2);
    // Water-like default when no density is known.
    expect(toGrams(1, "TABLESPOON")).toBeCloseTo(15, 2);
  });

  it("prefers a per-ingredient factor over a derived density", () => {
    // A cup of rice is a known 185 g, not 250 ml of water.
    expect(toGrams(1, "CUP", rice)).toBe(185);
    expect(toGrams(1, "CUP")).toBe(250);
  });

  it("converts count units when the ingredient knows its weight", () => {
    expect(toGrams(2, "PIECE", chicken)).toBe(360);
    expect(toGrams(3, "CLOVE", garlic)).toBe(15);
  });

  it("returns null rather than guessing an unknown count unit", () => {
    // This is the important one: a wrong conversion silently corrupts a
    // shopping list, so an unknown one must stay unknown.
    expect(toGrams(2, "PIECE", null)).toBeNull();
    expect(toGrams(1, "HANDFUL", chicken)).toBeNull();
  });

  it("round-trips through convert()", () => {
    expect(convert(500, "GRAM", "KILOGRAM")).toBeCloseTo(0.5, 6);
    expect(convert(2, "PIECE", "GRAM", chicken)).toBe(360);
    expect(convert(360, "GRAM", "PIECE", chicken)).toBe(2);
    expect(convert(1, "PIECE", "GRAM", null)).toBeNull();
  });

  it("parses free-text units from imported recipes", () => {
    expect(parseUnit("tbsp")).toBe("TABLESPOON");
    expect(parseUnit("Tablespoons")).toBe("TABLESPOON");
    expect(parseUnit("g.")).toBe("GRAM");
    expect(parseUnit("cloves")).toBe("CLOVE");
    expect(parseUnit("smidgen")).toBeNull();
  });
});

describe("display units", () => {
  it("promotes large masses to kilograms", () => {
    expect(bestDisplayUnit(1500)).toEqual({ quantity: 1.5, unit: "KILOGRAM" });
  });

  it("rounds mid-size masses to the nearest 5 g", () => {
    // False precision: nobody weighs out 263 g of mince at the shop.
    expect(bestDisplayUnit(263)).toEqual({ quantity: 265, unit: "GRAM" });
  });

  it("keeps small masses exact", () => {
    expect(bestDisplayUnit(12)).toEqual({ quantity: 12, unit: "GRAM" });
  });

  it("uses the natural count unit when the result is sensible", () => {
    expect(bestDisplayUnit(15, garlic)).toEqual({ quantity: 3, unit: "CLOVE" });
  });

  it("falls back to grams when a count would be a silly fraction", () => {
    // A fifth of a clove is not a shopping instruction.
    expect(bestDisplayUnit(1, garlic).unit).toBe("GRAM");
  });

  it("shows liquids in millilitres and litres", () => {
    // 460 g of oil at 0.92 g/ml is 500 ml.
    expect(bestDisplayUnit(460, oil)).toEqual({ quantity: 500, unit: "MILLILITRE" });
    // 920 g is exactly 1,000 ml, which reads better as 1 litre.
    expect(bestDisplayUnit(920, oil)).toEqual({ quantity: 1, unit: "LITRE" });
    expect(bestDisplayUnit(1840, oil)).toEqual({ quantity: 2, unit: "LITRE" });
  });
});

describe("name normalisation", () => {
  it("merges plural and punctuation variants", () => {
    expect(normaliseName("Red Onions")).toBe(normaliseName("red onion"));
    expect(normaliseName("Chicken breast (skinless)")).toBe(normaliseName("chicken breasts"));
  });

  it("does not over-stem short words", () => {
    // Naive stemming would turn "oats" into "oat" and merge unrelated things;
    // the 4-character guard keeps short nouns intact.
    expect(normaliseName("oats")).toBe("oats");
  });
});

describe("merging a shopping list", () => {
  const base = { category: "MEAT" as const, ingredient: chicken, costPer100g: 0.9 };

  it("merges the same ingredient across mixed units", () => {
    const items: MergeableItem[] = [
      { ...base, ingredientId: "chicken", name: "Chicken breast", quantity: 300, unit: "GRAM",
        source: { recipeId: "r1", recipeTitle: "Souvlaki bowls", servings: 2 } },
      { ...base, ingredientId: "chicken", name: "Chicken breast", quantity: 1, unit: "POUND",
        source: { recipeId: "r2", recipeTitle: "Katsu wraps", servings: 2 } },
      { ...base, ingredientId: "chicken", name: "Chicken breast", quantity: 2, unit: "PIECE",
        source: { recipeId: "r3", recipeTitle: "Air fryer chicken", servings: 2 } },
    ];

    const merged = mergeItems(items);
    expect(merged).toHaveLength(1);

    // 300 + 453.59 + 360 = 1113.59 g → 1.11 kg
    expect(merged[0]!.unit).toBe("KILOGRAM");
    expect(merged[0]!.quantity).toBeCloseTo(1.11, 2);
    expect(merged[0]!.grams).toBeCloseTo(1113.59, 1);
    expect(merged[0]!.sources).toHaveLength(3);
  });

  it("estimates cost from the merged mass", () => {
    const merged = mergeItems([
      { ...base, ingredientId: "chicken", name: "Chicken breast", quantity: 500, unit: "GRAM" },
    ]);
    expect(merged[0]!.estCost).toBeCloseTo(4.5, 2);
  });

  it("keeps unconvertible lines separate instead of guessing", () => {
    const items: MergeableItem[] = [
      { category: "PRODUCE", ingredientId: "kale", name: "Kale", quantity: 100, unit: "GRAM", ingredient: null },
      { category: "PRODUCE", ingredientId: "kale", name: "Kale", quantity: 2, unit: "HANDFUL", ingredient: null },
    ];
    const merged = mergeItems(items);
    expect(merged).toHaveLength(2);
    expect(merged.find((m) => m.unit === "HANDFUL")?.quantity).toBe(2);
    expect(merged.find((m) => m.unit === "GRAM")?.grams).toBe(100);
  });

  it("rounds count units up — you cannot buy 2.3 lemons", () => {
    const merged = mergeItems([
      { category: "FRUIT", ingredientId: null, name: "Lemon", quantity: 1.5, unit: "PIECE", ingredient: null },
      { category: "FRUIT", ingredientId: null, name: "Lemons", quantity: 0.8, unit: "PIECE", ingredient: null },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.quantity).toBe(3);
  });

  it("merges by name when there is no canonical ingredient", () => {
    const merged = mergeItems([
      { category: "PANTRY", ingredientId: null, name: "Soy sauce", quantity: 30, unit: "MILLILITRE" },
      { category: "PANTRY", ingredientId: null, name: "soy sauce", quantity: 2, unit: "TABLESPOON" },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.grams).toBeCloseTo(60, 1);
  });

  it("only marks a line optional when every recipe treated it so", () => {
    const merged = mergeItems([
      { category: "SPICES", ingredientId: "chilli", name: "Chilli flakes", quantity: 2, unit: "GRAM", optional: true },
      { category: "SPICES", ingredientId: "chilli", name: "Chilli flakes", quantity: 3, unit: "GRAM", optional: false },
    ]);
    expect(merged[0]!.optional).toBe(false);
  });

  it("ignores zero and negative quantities", () => {
    expect(mergeItems([
      { category: "PANTRY", ingredientId: "x", name: "Salt", quantity: 0, unit: "GRAM" },
    ])).toHaveLength(0);
  });
});

describe("pantry offsetting", () => {
  const list = mergeItems([
    { category: "MEAT", ingredientId: "chicken", name: "Chicken breast", quantity: 800, unit: "GRAM", ingredient: chicken },
    { category: "PANTRY", ingredientId: "rice", name: "Rice", quantity: 400, unit: "GRAM", ingredient: rice },
  ]);

  it("subtracts what is already owned", () => {
    const result = applyPantry(list, [
      { ingredientId: "chicken", name: "Chicken breast", quantity: 300, unit: "GRAM", ingredient: chicken },
    ]);
    const line = result.find((r) => r.ingredientId === "chicken")!;
    expect(line.pantryOffsetGrams).toBe(300);
    expect(line.coveredByPantry).toBe(false);
    expect(line.quantity).toBe(500);
  });

  it("marks a line covered only with headroom to spare", () => {
    // Exactly enough is not enough — a shopper arriving home short is the
    // failure this guard exists to prevent.
    const exact = applyPantry(list, [
      { ingredientId: "rice", name: "Rice", quantity: 400, unit: "GRAM", ingredient: rice },
    ]);
    expect(exact.find((r) => r.ingredientId === "rice")!.coveredByPantry).toBe(false);

    const plenty = applyPantry(list, [
      { ingredientId: "rice", name: "Rice", quantity: 900, unit: "GRAM", ingredient: rice },
    ]);
    expect(plenty.find((r) => r.ingredientId === "rice")!.coveredByPantry).toBe(true);
  });

  it("leaves unconvertible lines untouched", () => {
    const stubborn = mergeItems([
      { category: "PRODUCE", ingredientId: "kale", name: "Kale", quantity: 2, unit: "HANDFUL", ingredient: null },
    ]);
    const result = applyPantry(stubborn, [
      { ingredientId: "kale", name: "Kale", quantity: 500, unit: "GRAM", ingredient: null },
    ]);
    expect(result[0]!.pantryOffsetGrams).toBe(0);
    expect(result[0]!.quantity).toBe(2);
  });
});

describe("aisle grouping", () => {
  it("orders aisles the way a supermarket is walked", () => {
    const groups = groupByAisle([
      { category: "SPICES" as const, name: "Paprika" },
      { category: "PRODUCE" as const, name: "Onion" },
      { category: "DAIRY" as const, name: "Feta" },
    ]);
    expect(groups.map((g) => g.category)).toEqual(["PRODUCE", "DAIRY", "SPICES"]);
  });

  it("omits empty aisles", () => {
    const groups = groupByAisle([{ category: "MEAT" as const, name: "Turkey mince" }]);
    expect(groups).toHaveLength(1);
  });
});
