/**
 * Units and conversion.
 *
 * Everything reduces to grams where possible, because grams are the only frame
 * in which ingredient macros (stored per 100 g) and grocery quantities can be
 * combined. A recipe asking for "2 chicken breasts", another for "300 g chicken
 * breast" and a third for "1 lb chicken breast" must produce one shopping line.
 *
 * The hard case is *count* units — a clove, a breast, a slice. There is no
 * universal factor, so each ingredient carries its own `gramsPerUnit` map. When
 * a conversion genuinely cannot be done we say so rather than guessing; a wrong
 * conversion is worse than two separate lines on a shopping list.
 */

export type Unit =
  | "GRAM"
  | "KILOGRAM"
  | "MILLILITRE"
  | "LITRE"
  | "OUNCE"
  | "POUND"
  | "CUP"
  | "TABLESPOON"
  | "TEASPOON"
  | "PIECE"
  | "SLICE"
  | "CLOVE"
  | "PINCH"
  | "CAN"
  | "HANDFUL";

export type UnitKind = "mass" | "volume" | "count";

interface UnitMeta {
  kind: UnitKind;
  /** Grams (mass) or millilitres (volume) in one of this unit. */
  base: number;
  short: string;
  /** Plural for count units, which are the only ones we pluralise. */
  plural?: string;
}

export const UNITS: Record<Unit, UnitMeta> = {
  GRAM: { kind: "mass", base: 1, short: "g" },
  KILOGRAM: { kind: "mass", base: 1000, short: "kg" },
  OUNCE: { kind: "mass", base: 28.3495, short: "oz" },
  POUND: { kind: "mass", base: 453.592, short: "lb" },

  MILLILITRE: { kind: "volume", base: 1, short: "ml" },
  LITRE: { kind: "volume", base: 1000, short: "l" },
  // Metric cup. The US cup is 236.6 ml; the 3.4 ml difference is well inside
  // the noise of home cooking, and picking one keeps conversions stable.
  CUP: { kind: "volume", base: 250, short: "cup", plural: "cups" },
  TABLESPOON: { kind: "volume", base: 15, short: "tbsp" },
  TEASPOON: { kind: "volume", base: 5, short: "tsp" },

  PIECE: { kind: "count", base: 1, short: "", plural: "" },
  SLICE: { kind: "count", base: 1, short: "slice", plural: "slices" },
  CLOVE: { kind: "count", base: 1, short: "clove", plural: "cloves" },
  PINCH: { kind: "count", base: 1, short: "pinch", plural: "pinches" },
  CAN: { kind: "count", base: 1, short: "can", plural: "cans" },
  HANDFUL: { kind: "count", base: 1, short: "handful", plural: "handfuls" },
};

/** What a conversion needs to know about the ingredient it is converting. */
export interface ConvertibleIngredient {
  gramsPerUnit?: Record<string, number> | null;
  densityGPerMl?: number | null;
  defaultUnit?: Unit;
}

export function unitKind(unit: Unit): UnitKind {
  return UNITS[unit].kind;
}

export function formatUnit(unit: Unit, quantity: number): string {
  const meta = UNITS[unit];
  if (meta.kind === "count") {
    if (!meta.short) return "";
    return quantity === 1 ? meta.short : (meta.plural ?? meta.short);
  }
  return meta.short;
}

/**
 * Converts a quantity to grams.
 *
 * Returns null when the conversion is not knowable — a count unit with no
 * per-ingredient factor. Callers must handle null by keeping the line separate,
 * never by substituting a default.
 */
export function toGrams(
  quantity: number,
  unit: Unit,
  ingredient?: ConvertibleIngredient | null,
): number | null {
  const meta = UNITS[unit];

  // A per-ingredient factor always wins, including for volume: "1 cup of rice"
  // is a known 185 g, which beats deriving it from a density.
  const explicit = ingredient?.gramsPerUnit?.[unit];
  if (typeof explicit === "number" && Number.isFinite(explicit)) {
    return quantity * explicit;
  }

  if (meta.kind === "mass") {
    return quantity * meta.base;
  }

  if (meta.kind === "volume") {
    const ml = quantity * meta.base;
    // Water-like density is a sound default for volumes: stocks, milk, juice and
    // most liquids sit within a few percent of 1 g/ml.
    const density = ingredient?.densityGPerMl ?? 1;
    return ml * density;
  }

  // Count unit with no factor — genuinely unknown.
  return null;
}

/** Converts grams back into a target unit. Null when not knowable. */
export function fromGrams(
  grams: number,
  unit: Unit,
  ingredient?: ConvertibleIngredient | null,
): number | null {
  const meta = UNITS[unit];

  const explicit = ingredient?.gramsPerUnit?.[unit];
  if (typeof explicit === "number" && explicit > 0) {
    return grams / explicit;
  }

  if (meta.kind === "mass") return grams / meta.base;

  if (meta.kind === "volume") {
    const density = ingredient?.densityGPerMl ?? 1;
    return grams / density / meta.base;
  }

  return null;
}

/** Direct conversion between two units for the same ingredient. */
export function convert(
  quantity: number,
  from: Unit,
  to: Unit,
  ingredient?: ConvertibleIngredient | null,
): number | null {
  if (from === to) return quantity;
  const grams = toGrams(quantity, from, ingredient);
  if (grams === null) return null;
  return fromGrams(grams, to, ingredient);
}

/**
 * Chooses the unit a human would actually write on a shopping list.
 *
 * The rules encode how people shop rather than what is mathematically tidy:
 * you buy garlic in cloves and chicken in grams, you write 1.2 kg rather than
 * 1200 g, and nobody writes 0.4 eggs.
 */
export function bestDisplayUnit(
  grams: number,
  ingredient?: ConvertibleIngredient | null,
): { quantity: number; unit: Unit } {
  const preferred = ingredient?.defaultUnit;

  // Honour the ingredient's natural unit when it is countable and the result is
  // a sensible whole-ish number. Half a clove is fine; a fifth of one is not.
  if (preferred && UNITS[preferred].kind === "count") {
    const count = fromGrams(grams, preferred, ingredient);
    if (count !== null && count >= 0.5) {
      return { quantity: Math.round(count * 2) / 2, unit: preferred };
    }
  }

  const isLiquid = ingredient?.densityGPerMl != null || preferred === "MILLILITRE" || preferred === "LITRE";

  if (isLiquid) {
    const ml = fromGrams(grams, "MILLILITRE", ingredient) ?? grams;
    return ml >= 1000
      ? { quantity: Math.round((ml / 1000) * 100) / 100, unit: "LITRE" }
      : { quantity: Math.round(ml), unit: "MILLILITRE" };
  }

  if (grams >= 1000) {
    return { quantity: Math.round((grams / 1000) * 100) / 100, unit: "KILOGRAM" };
  }

  // Round to 5 g above 50 g. Shopping does not need single-gram precision, and
  // "265 g of mince" reads as false accuracy next to "265 g".
  return {
    quantity: grams >= 50 ? Math.round(grams / 5) * 5 : Math.round(grams),
    unit: "GRAM",
  };
}

/** Parses a free-text unit into a canonical one. Used by recipe import. */
const UNIT_ALIASES: Record<string, Unit> = {
  g: "GRAM", gram: "GRAM", grams: "GRAM", gr: "GRAM",
  kg: "KILOGRAM", kilo: "KILOGRAM", kilos: "KILOGRAM", kilogram: "KILOGRAM", kilograms: "KILOGRAM",
  ml: "MILLILITRE", millilitre: "MILLILITRE", milliliter: "MILLILITRE", millilitres: "MILLILITRE", milliliters: "MILLILITRE",
  l: "LITRE", litre: "LITRE", liter: "LITRE", litres: "LITRE", liters: "LITRE",
  oz: "OUNCE", ounce: "OUNCE", ounces: "OUNCE",
  lb: "POUND", lbs: "POUND", pound: "POUND", pounds: "POUND",
  cup: "CUP", cups: "CUP",
  tbsp: "TABLESPOON", tablespoon: "TABLESPOON", tablespoons: "TABLESPOON", tbs: "TABLESPOON", tb: "TABLESPOON",
  tsp: "TEASPOON", teaspoon: "TEASPOON", teaspoons: "TEASPOON",
  clove: "CLOVE", cloves: "CLOVE",
  slice: "SLICE", slices: "SLICE",
  pinch: "PINCH", pinches: "PINCH",
  can: "CAN", cans: "CAN", tin: "CAN", tins: "CAN",
  handful: "HANDFUL", handfuls: "HANDFUL",
  piece: "PIECE", pieces: "PIECE", whole: "PIECE",
};

export function parseUnit(input: string): Unit | null {
  const key = input.trim().toLowerCase().replace(/\.$/, "");
  return UNIT_ALIASES[key] ?? null;
}
