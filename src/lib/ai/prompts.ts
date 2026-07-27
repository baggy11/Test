import type { GenerateRequest, ImproveGoal } from "./schemas";

/**
 * Prompts.
 *
 * Two rules shape all of these:
 *
 * 1. **Dietary exclusions are stated as absolute constraints, repeated, and
 *    verified after parsing.** A model that forgets "no fish" once has broken
 *    the single promise this user cares most about, so the prompt says it
 *    twice and `service.ts` checks the output independently.
 * 2. **The model returns structure, never prose.** Macros are computed from our
 *    own ingredient database afterwards, because asking an LLM for calorie
 *    counts produces confident, plausible, wrong numbers.
 */

const JSON_SHAPE = `{
  "title": string,
  "subtitle": string (optional, max 12 words),
  "description": string (2-3 sentences; include one genuinely useful technique tip),
  "servings": integer,
  "prepMinutes": integer,
  "cookMinutes": integer,
  "difficulty": "EASY" | "MEDIUM" | "HARD",
  "cuisine": string,
  "mealTypes": string[] (from: breakfast, lunch, dinner, snack, dessert, sauce),
  "tags": string[] (from: high-protein, low-calorie, quick, under-30, meal-prep, freezer, comfort-food, high-volume, vegetarian, one-pot, no-cook, protein-dessert),
  "equipment": string[] (from: hob, oven, air-fryer, thermomix, blender, toaster),
  "ingredients": [{ "name": string, "quantity": number, "unit": UNIT, "note": string?, "optional": boolean? }],
  "steps": [{ "text": string, "timerSeconds": integer? }]
}

UNIT must be one of: GRAM, KILOGRAM, MILLILITRE, LITRE, OUNCE, POUND, CUP,
TABLESPOON, TEASPOON, PIECE, SLICE, CLOVE, PINCH, CAN, HANDFUL.`;

export const RECIPE_SYSTEM_PROMPT = `You are the recipe developer for a premium cooking app. You write recipes the way a good chef writes for home cooks: precise quantities, real technique, and no filler.

Rules you must never break:
- Reply with a single JSON object and nothing else. No prose, no markdown, no code fences.
- Use metric quantities as the default.
- Never include an ingredient the user has excluded. This is a hard constraint, not a preference.
- Do NOT provide calorie or macro numbers. They are computed from a verified food database afterwards, and invented numbers would corrupt the user's tracking.
- Every step should be an instruction someone can act on. Include the *why* for anything non-obvious — the detail that separates a good recipe from a list of actions.
- Prefer ordinary supermarket ingredients over specialist ones.

The JSON shape:
${JSON_SHAPE}`;

export function buildGeneratePrompt(request: GenerateRequest): string {
  const lines: string[] = ["Create one recipe."];

  if (request.haveIngredients.length > 0) {
    lines.push(
      `\nThe cook already has these and wants to use as many as possible: ${request.haveIngredients.join(", ")}.`,
      "You may add common staples (oil, salt, pepper, dried herbs, garlic, onion) freely. Adding two or three other easily-bought ingredients is fine if the dish needs them.",
    );
  }

  if (request.targetKcal) {
    lines.push(`\nAim for roughly ${request.targetKcal} kcal per serving. Design the portion sizes to land near that — do not state the number.`);
  }
  if (request.targetProteinG) {
    lines.push(`Aim for at least ${request.targetProteinG}g of protein per serving. Choose genuinely protein-dense ingredients rather than adding protein powder unless it's a dessert.`);
  }
  if (request.cuisine) lines.push(`Cuisine: ${request.cuisine}.`);
  if (request.mealType) lines.push(`This is for ${request.mealType}.`);
  if (request.maxMinutes) {
    lines.push(`Total time from starting to eating must be under ${request.maxMinutes} minutes.`);
  }
  if (request.equipment.length > 0) {
    lines.push(`Write it for this equipment: ${request.equipment.join(", ")}. Include real temperatures and times for it.`);
  }
  if (request.mood) lines.push(`The cook says: "${request.mood}". Let that steer the dish.`);

  if (request.avoid.length > 0) {
    const exceptions = request.allowExceptions.length > 0
      ? ` The only exceptions, which ARE allowed: ${request.allowExceptions.join(", ")}.`
      : "";
    lines.push(
      `\nABSOLUTE EXCLUSION — the recipe must contain none of the following, in any form, including as a sauce or seasoning: ${request.avoid.join(", ")}.${exceptions}`,
      "Check your ingredient list against that exclusion before replying.",
    );
  }

  return lines.join("\n");
}

const IMPROVE_INSTRUCTIONS: Record<ImproveGoal, string> = {
  "higher-protein":
    "Raise the protein per serving substantially. Swap ingredients for protein-dense equivalents (Greek yogurt for cream, cottage cheese for ricotta, lean mince for standard, legume pasta for wheat) and increase the protein component. Do not simply add protein powder to a savoury dish.",
  "lower-calorie":
    "Cut the calories per serving meaningfully while keeping it satisfying. Prefer swaps and technique changes over shrinking portions — a smaller portion is not a recipe improvement. Increase the volume of vegetables so the plate still looks like a meal.",
  healthier:
    "Increase fibre and vegetables, reduce processed fat and refined carbohydrate, and keep it genuinely enjoyable. Do not turn it into a salad.",
  "meal-prep":
    "Rewrite for batch cooking: scale to 4-5 portions, choose components that hold up for four days in a fridge, and add explicit storage and reheating instructions in the steps. Note anything that should be added fresh on the day.",
  "air-fryer":
    "Rewrite for an air fryer. Give real temperatures in °C and times, say when to shake or turn the basket, and note anything that must still be done on the hob. Do not pretend a step works in an air fryer if it doesn't.",
  thermomix:
    "Rewrite for a Thermomix. Use the standard notation for each step — time, temperature, speed, and reverse where needed (e.g. '5 min / 100°C / reverse / speed 1'). Keep the number of bowl-washes to a minimum. Include a short conventional-hob fallback as the final step.",
};

export function buildImprovePrompt(
  recipe: {
    title: string;
    servings: number;
    ingredients: Array<{ name: string; quantity: number; unit: string; note?: string | null }>;
    steps: string[];
  },
  goal: ImproveGoal,
  avoid: string[],
  allowExceptions: string[],
): string {
  const ingredientList = recipe.ingredients
    .map((i) => `- ${i.quantity} ${i.unit} ${i.name}${i.note ? `, ${i.note}` : ""}`)
    .join("\n");

  const stepList = recipe.steps.map((step, i) => `${i + 1}. ${step}`).join("\n");

  const exclusion = avoid.length
    ? `\nABSOLUTE EXCLUSION — must contain none of: ${avoid.join(", ")}.${
        allowExceptions.length ? ` Allowed exceptions: ${allowExceptions.join(", ")}.` : ""
      }`
    : "";

  return `Rewrite this recipe.

GOAL: ${IMPROVE_INSTRUCTIONS[goal]}

ORIGINAL — ${recipe.title} (serves ${recipe.servings})

Ingredients:
${ingredientList}

Method:
${stepList}
${exclusion}

Return the complete rewritten recipe as JSON. Give it a title that makes the change clear. In the description, say in one sentence what you changed and why it works.`;
}

export const IMPORT_SYSTEM_PROMPT = `You extract structured recipes from messy text — social media captions, video descriptions, blog posts, screenshots transcribed by hand.

Rules:
- Reply with a single JSON object and nothing else.
- Extract only what is actually in the text. Do not invent ingredients or steps that were not stated.
- If quantities are missing, infer sensible ones for the stated number of servings and keep them conservative.
- Convert everything to metric where the original is ambiguous.
- Ignore hashtags, follow prompts, affiliate links and engagement bait.
- Do NOT provide calorie or macro numbers; they are computed separately from a verified database.

The JSON shape:
${JSON_SHAPE}`;

export function buildImportPrompt(source: string, text: string): string {
  return `Extract the recipe from the following ${source}.

If there is no actual recipe in the text — just a description of food with no ingredients or method — return a JSON object with a "title" and empty "ingredients" and "steps" arrays rather than inventing one.

---
${text.slice(0, 14000)}
---`;
}
