import { z } from "zod";

/**
 * The contract between the AI layer and the rest of the app.
 *
 * All model output is parsed through these before it reaches the database. An
 * LLM returning malformed or hallucinated structure is an expected condition,
 * not an exception — so the schema is the boundary, and nothing downstream ever
 * sees unvalidated output.
 */

export const UNIT_VALUES = [
  "GRAM", "KILOGRAM", "MILLILITRE", "LITRE", "OUNCE", "POUND",
  "CUP", "TABLESPOON", "TEASPOON", "PIECE", "SLICE", "CLOVE",
  "PINCH", "CAN", "HANDFUL",
] as const;

export const aiIngredientSchema = z.object({
  /** Free text as the model wrote it — matched to the canonical table later. */
  name: z.string().trim().min(1).max(80),
  quantity: z.coerce.number().min(0).max(10000),
  unit: z.enum(UNIT_VALUES).catch("GRAM"),
  note: z.string().trim().max(120).optional(),
  optional: z.boolean().optional(),
});

export const aiStepSchema = z.object({
  text: z.string().trim().min(1).max(1200),
  timerSeconds: z.coerce.number().int().min(0).max(86400).optional(),
});

export const aiRecipeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().max(140).optional(),
  description: z.string().trim().max(1200).optional(),
  servings: z.coerce.number().int().min(1).max(24).catch(2),
  prepMinutes: z.coerce.number().int().min(0).max(600).catch(10),
  cookMinutes: z.coerce.number().int().min(0).max(600).catch(20),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).catch("EASY"),
  cuisine: z.string().trim().max(40).catch("Other"),
  mealTypes: z.array(z.string().trim().toLowerCase()).max(6).catch([]),
  tags: z.array(z.string().trim().toLowerCase()).max(14).catch([]),
  equipment: z.array(z.string().trim().toLowerCase()).max(8).catch([]),
  ingredients: z.array(aiIngredientSchema).min(1).max(40),
  steps: z.array(aiStepSchema).min(1).max(30),
});

export type AiRecipe = z.infer<typeof aiRecipeSchema>;
export type AiIngredient = z.infer<typeof aiIngredientSchema>;

export const generateRequestSchema = z.object({
  /** Ingredients the user already has. */
  haveIngredients: z.array(z.string().trim()).max(30).default([]),
  targetKcal: z.number().min(100).max(3000).optional(),
  targetProteinG: z.number().min(5).max(200).optional(),
  cuisine: z.string().trim().max(40).optional(),
  maxMinutes: z.number().min(5).max(240).optional(),
  equipment: z.array(z.string()).max(6).default([]),
  mealType: z.string().trim().max(20).optional(),
  mood: z.string().trim().max(120).optional(),
  /** Hard exclusions. Enforced in the prompt *and* verified after parsing. */
  avoid: z.array(z.string().trim()).max(30).default([]),
  allowExceptions: z.array(z.string().trim()).max(10).default([]),
});

export type GenerateRequest = z.infer<typeof generateRequestSchema>;

export const improveRequestSchema = z.object({
  recipeId: z.string().min(1),
  goal: z.enum([
    "higher-protein",
    "lower-calorie",
    "healthier",
    "meal-prep",
    "air-fryer",
    "thermomix",
  ]),
});

export type ImproveGoal = z.infer<typeof improveRequestSchema>["goal"];

export const IMPROVE_GOALS: Array<{ value: ImproveGoal; label: string; description: string }> = [
  { value: "higher-protein", label: "More protein", description: "Push protein up without wrecking the flavour" },
  { value: "lower-calorie", label: "Fewer calories", description: "Same dish, lighter — usually swaps, not smaller portions" },
  { value: "healthier", label: "Make it healthier", description: "More fibre and vegetables, less processed fat" },
  { value: "meal-prep", label: "Meal prep version", description: "Scaled up and rewritten to survive four days in a fridge" },
  { value: "air-fryer", label: "Air fryer version", description: "Rewritten for the basket, with times and temperatures" },
  { value: "thermomix", label: "Thermomix version", description: "Converted to bowl steps with speeds and temperatures" },
];

export const importRequestSchema = z
  .object({
    url: z.string().url().max(2000).optional(),
    text: z.string().trim().max(20000).optional(),
  })
  .refine((value) => Boolean(value.url || value.text), {
    message: "Paste a link or the recipe text.",
  });
