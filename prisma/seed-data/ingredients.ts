/**
 * Canonical ingredient database.
 *
 * Macros are per 100 g of the ingredient *as bought* — raw chicken, dry pasta,
 * dry rice — because that is what a recipe writes and what a shopping list
 * needs. Cooked weights vary with method and would make every number a guess.
 *
 * `gramsPerUnit` is what makes "2 chicken breasts" and "300 g chicken" merge
 * into one shopping line. Where a factor is genuinely unknowable we leave it
 * out, and the merge logic keeps those lines separate rather than inventing one.
 *
 * Costs are rough euro-per-100 g retail figures, used only for the shopping
 * list's estimate. They are labelled as an estimate everywhere they surface.
 */

import type { AisleCategory, Unit } from "@prisma/client";

export interface IngredientSeed {
  slug: string;
  name: string;
  category: AisleCategory;
  /** per 100 g */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  defaultUnit?: Unit;
  gramsPerUnit?: Record<string, number>;
  densityGPerMl?: number;
  costPer100g?: number;
  isFish?: boolean;
  aliases?: string[];
}

export const INGREDIENTS: IngredientSeed[] = [
  // ---------------------------------------------------------------- meat ---
  { slug: "chicken-breast", name: "Chicken breast", category: "MEAT", kcal: 120, protein: 22.5, carbs: 0, fat: 2.6, gramsPerUnit: { PIECE: 180 }, costPer100g: 0.95, aliases: ["chicken breasts", "chicken fillet"] },
  { slug: "chicken-thigh", name: "Chicken thigh (boneless)", category: "MEAT", kcal: 121, protein: 19.7, carbs: 0, fat: 4.2, gramsPerUnit: { PIECE: 90 }, costPer100g: 0.75 },
  { slug: "chicken-mince", name: "Chicken mince", category: "MEAT", kcal: 143, protein: 21, carbs: 0, fat: 6.2, costPer100g: 0.9 },
  { slug: "turkey-mince", name: "Turkey mince (5% fat)", category: "MEAT", kcal: 145, protein: 21.5, carbs: 0, fat: 6.5, costPer100g: 1.05, aliases: ["turkey breast mince"] },
  { slug: "turkey-breast", name: "Turkey breast", category: "MEAT", kcal: 111, protein: 24, carbs: 0, fat: 1.2, gramsPerUnit: { PIECE: 160 }, costPer100g: 1.2 },
  { slug: "beef-mince-5", name: "Lean beef mince (5% fat)", category: "MEAT", kcal: 137, protein: 21, carbs: 0, fat: 5.5, costPer100g: 1.15, aliases: ["lean mince", "ground beef"] },
  { slug: "beef-steak", name: "Sirloin steak", category: "MEAT", kcal: 150, protein: 22, carbs: 0, fat: 6.5, gramsPerUnit: { PIECE: 200 }, costPer100g: 2.4 },
  { slug: "bacon-medallions", name: "Bacon medallions", category: "MEAT", kcal: 130, protein: 22, carbs: 0.5, fat: 4.5, gramsPerUnit: { SLICE: 25 }, costPer100g: 1.6 },
  { slug: "chorizo", name: "Chorizo", category: "MEAT", kcal: 340, protein: 21, carbs: 2, fat: 27, costPer100g: 2.1 },
  { slug: "hake-fillet", name: "Hake fillet", category: "MEAT", kcal: 90, protein: 18.3, carbs: 0, fat: 1.8, gramsPerUnit: { PIECE: 150 }, costPer100g: 1.9, isFish: true, aliases: ["merluza", "merluccius"] },

  // --------------------------------------------------------------- dairy ---
  { slug: "eggs", name: "Eggs", category: "DAIRY", kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 50 }, costPer100g: 0.55 },
  { slug: "egg-whites", name: "Egg whites", category: "DAIRY", kcal: 52, protein: 11, carbs: 0.7, fat: 0.2, densityGPerMl: 1.03, costPer100g: 0.65 },
  { slug: "philadelphia-light", name: "Philadelphia Light", category: "DAIRY", kcal: 160, protein: 8.5, carbs: 5.5, fat: 11.5, gramsPerUnit: { TABLESPOON: 15 }, costPer100g: 1.3, aliases: ["cream cheese", "light cream cheese"] },
  { slug: "mozzarella", name: "Mozzarella (grated)", category: "DAIRY", kcal: 254, protein: 24, carbs: 3, fat: 16, costPer100g: 1.15 },
  { slug: "mozzarella-ball", name: "Fresh mozzarella", category: "DAIRY", kcal: 280, protein: 22, carbs: 2.2, fat: 21, gramsPerUnit: { PIECE: 125 }, costPer100g: 1.4 },
  { slug: "feta", name: "Feta", category: "DAIRY", kcal: 264, protein: 14.2, carbs: 4.1, fat: 21.3, costPer100g: 1.5 },
  { slug: "halloumi", name: "Halloumi", category: "DAIRY", kcal: 321, protein: 22, carbs: 2.2, fat: 25, costPer100g: 1.9 },
  { slug: "parmesan", name: "Parmesan", category: "DAIRY", kcal: 392, protein: 35.8, carbs: 3.2, fat: 25.8, gramsPerUnit: { TABLESPOON: 6 }, costPer100g: 2.5 },
  { slug: "cheddar-light", name: "Light mature cheddar", category: "DAIRY", kcal: 273, protein: 32, carbs: 0.1, fat: 15.5, gramsPerUnit: { SLICE: 20 }, costPer100g: 1.4 },
  { slug: "greek-yogurt-0", name: "Greek yogurt (0%)", category: "DAIRY", kcal: 59, protein: 10.3, carbs: 3.6, fat: 0.4, gramsPerUnit: { TABLESPOON: 18 }, densityGPerMl: 1.04, costPer100g: 0.42 },
  { slug: "cottage-cheese", name: "Cottage cheese", category: "DAIRY", kcal: 98, protein: 11, carbs: 3.4, fat: 4.3, costPer100g: 0.5 },
  { slug: "skimmed-milk", name: "Skimmed milk", category: "DAIRY", kcal: 34, protein: 3.4, carbs: 5, fat: 0.1, defaultUnit: "MILLILITRE", densityGPerMl: 1.03, costPer100g: 0.11 },
  { slug: "butter", name: "Butter", category: "DAIRY", kcal: 717, protein: 0.9, carbs: 0.1, fat: 81, gramsPerUnit: { TABLESPOON: 14 }, costPer100g: 0.9 },
  { slug: "tzatziki", name: "Tzatziki", category: "DAIRY", kcal: 60, protein: 3, carbs: 4, fat: 3.5, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 0.9 },

  // ------------------------------------------------------------- produce ---
  { slug: "onion", name: "Onion", category: "PRODUCE", kcal: 40, protein: 1.1, carbs: 9.3, fat: 0.1, fiber: 1.7, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 150 }, costPer100g: 0.12 },
  { slug: "red-onion", name: "Red onion", category: "PRODUCE", kcal: 40, protein: 1.1, carbs: 9, fat: 0.1, fiber: 1.7, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 140 }, costPer100g: 0.16 },
  { slug: "spring-onion", name: "Spring onions", category: "PRODUCE", kcal: 32, protein: 1.8, carbs: 7.3, fat: 0.2, fiber: 2.6, gramsPerUnit: { PIECE: 15 }, costPer100g: 0.4 },
  { slug: "garlic", name: "Garlic", category: "PRODUCE", kcal: 149, protein: 6.4, carbs: 33, fat: 0.5, fiber: 2.1, defaultUnit: "CLOVE", gramsPerUnit: { CLOVE: 5, PIECE: 45 }, costPer100g: 0.6 },
  { slug: "bell-pepper", name: "Bell pepper", category: "PRODUCE", kcal: 31, protein: 1, carbs: 6, fat: 0.3, fiber: 2.1, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 160 }, costPer100g: 0.35 },
  { slug: "courgette", name: "Courgette", category: "PRODUCE", kcal: 17, protein: 1.2, carbs: 3.1, fat: 0.3, fiber: 1, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 200 }, costPer100g: 0.25, aliases: ["zucchini"] },
  { slug: "aubergine", name: "Aubergine", category: "PRODUCE", kcal: 25, protein: 1, carbs: 5.9, fat: 0.2, fiber: 3, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 250 }, costPer100g: 0.3, aliases: ["eggplant"] },
  { slug: "mushrooms", name: "Chestnut mushrooms", category: "PRODUCE", kcal: 22, protein: 3.1, carbs: 3.3, fat: 0.3, fiber: 1, costPer100g: 0.4 },
  { slug: "spinach", name: "Baby spinach", category: "PRODUCE", kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2, gramsPerUnit: { HANDFUL: 30 }, costPer100g: 0.7 },
  { slug: "broccoli", name: "Broccoli", category: "PRODUCE", kcal: 34, protein: 2.8, carbs: 6.6, fat: 0.4, fiber: 2.6, costPer100g: 0.3 },
  { slug: "cherry-tomatoes", name: "Cherry tomatoes", category: "PRODUCE", kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, gramsPerUnit: { PIECE: 17 }, costPer100g: 0.45 },
  { slug: "tomato", name: "Tomatoes", category: "PRODUCE", kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 120 }, costPer100g: 0.3 },
  { slug: "cucumber", name: "Cucumber", category: "PRODUCE", kcal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fiber: 0.5, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 300 }, costPer100g: 0.2 },
  { slug: "lettuce", name: "Romaine lettuce", category: "PRODUCE", kcal: 17, protein: 1.2, carbs: 3.3, fat: 0.3, fiber: 2.1, gramsPerUnit: { HANDFUL: 25, PIECE: 300 }, costPer100g: 0.35 },
  { slug: "rocket", name: "Rocket", category: "PRODUCE", kcal: 25, protein: 2.6, carbs: 3.7, fat: 0.7, fiber: 1.6, gramsPerUnit: { HANDFUL: 20 }, costPer100g: 1.1 },
  { slug: "avocado", name: "Avocado", category: "PRODUCE", kcal: 160, protein: 2, carbs: 8.5, fat: 14.7, fiber: 6.7, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 150 }, costPer100g: 0.9 },
  { slug: "carrot", name: "Carrots", category: "PRODUCE", kcal: 41, protein: 0.9, carbs: 9.6, fat: 0.2, fiber: 2.8, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 80 }, costPer100g: 0.12 },
  { slug: "potato", name: "Potatoes", category: "PRODUCE", kcal: 77, protein: 2, carbs: 17, fat: 0.1, fiber: 2.2, gramsPerUnit: { PIECE: 180 }, costPer100g: 0.12 },
  { slug: "sweet-potato", name: "Sweet potato", category: "PRODUCE", kcal: 86, protein: 1.6, carbs: 20, fat: 0.1, fiber: 3, gramsPerUnit: { PIECE: 200 }, costPer100g: 0.22 },
  { slug: "green-beans", name: "Green beans", category: "PRODUCE", kcal: 31, protein: 1.8, carbs: 7, fat: 0.1, fiber: 3.4, costPer100g: 0.4 },
  { slug: "asparagus", name: "Asparagus", category: "PRODUCE", kcal: 20, protein: 2.2, carbs: 3.9, fat: 0.1, fiber: 2.1, costPer100g: 1.2 },
  { slug: "ginger", name: "Fresh ginger", category: "PRODUCE", kcal: 80, protein: 1.8, carbs: 18, fat: 0.8, fiber: 2, costPer100g: 0.8 },
  { slug: "chilli", name: "Red chilli", category: "PRODUCE", kcal: 40, protein: 1.9, carbs: 8.8, fat: 0.4, fiber: 1.5, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 15 }, costPer100g: 1.2 },
  { slug: "basil", name: "Fresh basil", category: "PRODUCE", kcal: 23, protein: 3.2, carbs: 2.7, fat: 0.6, fiber: 1.6, gramsPerUnit: { HANDFUL: 10 }, costPer100g: 3 },
  { slug: "coriander", name: "Fresh coriander", category: "PRODUCE", kcal: 23, protein: 2.1, carbs: 3.7, fat: 0.5, fiber: 2.8, gramsPerUnit: { HANDFUL: 10 }, costPer100g: 2.6 },
  { slug: "parsley", name: "Fresh parsley", category: "PRODUCE", kcal: 36, protein: 3, carbs: 6.3, fat: 0.8, fiber: 3.3, gramsPerUnit: { HANDFUL: 10 }, costPer100g: 2.6 },
  { slug: "dill", name: "Fresh dill", category: "PRODUCE", kcal: 43, protein: 3.5, carbs: 7, fat: 1.1, fiber: 2.1, gramsPerUnit: { HANDFUL: 8 }, costPer100g: 3.2 },
  { slug: "mint", name: "Fresh mint", category: "PRODUCE", kcal: 44, protein: 3.3, carbs: 8.4, fat: 0.7, fiber: 6.8, gramsPerUnit: { HANDFUL: 8 }, costPer100g: 3.2 },

  // ----------------------------------------------------------------fruit ---
  { slug: "lemon", name: "Lemon", category: "FRUIT", kcal: 29, protein: 1.1, carbs: 9.3, fat: 0.3, fiber: 2.8, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 100 }, costPer100g: 0.35 },
  { slug: "lime", name: "Lime", category: "FRUIT", kcal: 30, protein: 0.7, carbs: 10.5, fat: 0.2, fiber: 2.8, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 70 }, costPer100g: 0.5 },
  { slug: "banana", name: "Banana", category: "FRUIT", kcal: 89, protein: 1.1, carbs: 23, fat: 0.3, fiber: 2.6, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 118 }, costPer100g: 0.16 },
  { slug: "blueberries", name: "Blueberries", category: "FRUIT", kcal: 57, protein: 0.7, carbs: 14, fat: 0.3, fiber: 2.4, gramsPerUnit: { HANDFUL: 40 }, costPer100g: 1.4 },
  { slug: "strawberries", name: "Strawberries", category: "FRUIT", kcal: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fiber: 2, costPer100g: 0.8 },
  { slug: "raspberries", name: "Raspberries", category: "FRUIT", kcal: 52, protein: 1.2, carbs: 12, fat: 0.7, fiber: 6.5, costPer100g: 1.6 },

  // --------------------------------------------------------------- carbs ---
  { slug: "pasta", name: "Pasta (dry)", category: "PANTRY", kcal: 371, protein: 13, carbs: 74.7, fat: 1.5, fiber: 3.2, costPer100g: 0.15 },
  { slug: "protein-pasta", name: "Red lentil pasta (dry)", category: "PANTRY", kcal: 340, protein: 25, carbs: 45, fat: 2.5, fiber: 8, costPer100g: 0.55, aliases: ["legume pasta", "high protein pasta"] },
  { slug: "basmati-rice", name: "Basmati rice (dry)", category: "PANTRY", kcal: 356, protein: 8.5, carbs: 78, fat: 0.9, fiber: 1.4, gramsPerUnit: { CUP: 185 }, costPer100g: 0.2 },
  { slug: "jasmine-rice", name: "Jasmine rice (dry)", category: "PANTRY", kcal: 360, protein: 7, carbs: 79, fat: 0.6, fiber: 1.2, gramsPerUnit: { CUP: 185 }, costPer100g: 0.22 },
  { slug: "couscous", name: "Couscous (dry)", category: "PANTRY", kcal: 376, protein: 12.8, carbs: 77, fat: 0.6, fiber: 5, costPer100g: 0.3 },
  { slug: "orzo", name: "Orzo (dry)", category: "PANTRY", kcal: 371, protein: 12.5, carbs: 75, fat: 1.4, fiber: 3, costPer100g: 0.3 },
  { slug: "quinoa", name: "Quinoa (dry)", category: "PANTRY", kcal: 368, protein: 14, carbs: 64, fat: 6, fiber: 7, costPer100g: 0.6 },
  { slug: "oats", name: "Rolled oats", category: "PANTRY", kcal: 379, protein: 13.2, carbs: 67, fat: 6.5, fiber: 10.1, costPer100g: 0.16 },
  { slug: "noodles", name: "Egg noodles (dry)", category: "PANTRY", kcal: 384, protein: 14, carbs: 71, fat: 4.4, fiber: 3.3, gramsPerUnit: { PIECE: 62 }, costPer100g: 0.35 },
  { slug: "rice-noodles", name: "Rice noodles (dry)", category: "PANTRY", kcal: 364, protein: 3.4, carbs: 83, fat: 0.6, fiber: 1.6, costPer100g: 0.45 },
  { slug: "tortilla-wrap", name: "Tortilla wraps", category: "BAKERY", kcal: 300, protein: 8.5, carbs: 50, fat: 6.5, fiber: 3, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 62 }, costPer100g: 0.6 },
  { slug: "protein-wrap", name: "High-protein wraps", category: "BAKERY", kcal: 230, protein: 20, carbs: 26, fat: 5, fiber: 15, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 60 }, costPer100g: 1.1 },
  { slug: "burger-bun", name: "Brioche burger buns", category: "BAKERY", kcal: 300, protein: 9, carbs: 50, fat: 7, fiber: 2.4, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 70 }, costPer100g: 0.7 },
  { slug: "sourdough", name: "Sourdough bread", category: "BAKERY", kcal: 260, protein: 9, carbs: 51, fat: 1.8, fiber: 2.4, gramsPerUnit: { SLICE: 45 }, costPer100g: 0.5 },
  { slug: "pitta", name: "Wholemeal pitta", category: "BAKERY", kcal: 262, protein: 9.5, carbs: 48, fat: 1.6, fiber: 6, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 60 }, costPer100g: 0.5 },
  { slug: "panko", name: "Panko breadcrumbs", category: "PANTRY", kcal: 380, protein: 12, carbs: 75, fat: 3, fiber: 3, gramsPerUnit: { TABLESPOON: 7 }, costPer100g: 0.6 },
  { slug: "flour", name: "Plain flour", category: "PANTRY", kcal: 364, protein: 10, carbs: 76, fat: 1, fiber: 2.7, gramsPerUnit: { TABLESPOON: 8, CUP: 125 }, costPer100g: 0.1 },
  { slug: "cornflour", name: "Cornflour", category: "PANTRY", kcal: 381, protein: 0.3, carbs: 91, fat: 0.1, gramsPerUnit: { TABLESPOON: 8 }, costPer100g: 0.2 },

  // ------------------------------------------------------------- pantry ----
  { slug: "chopped-tomatoes", name: "Chopped tomatoes (tinned)", category: "PANTRY", kcal: 32, protein: 1.3, carbs: 5.5, fat: 0.3, fiber: 1.4, defaultUnit: "CAN", gramsPerUnit: { CAN: 400 }, costPer100g: 0.12 },
  { slug: "passata", name: "Passata", category: "PANTRY", kcal: 35, protein: 1.5, carbs: 6, fat: 0.3, fiber: 1.5, densityGPerMl: 1.05, costPer100g: 0.15 },
  { slug: "tomato-puree", name: "Tomato purée", category: "PANTRY", kcal: 82, protein: 4.3, carbs: 15, fat: 0.5, fiber: 3, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 0.4 },
  { slug: "chickpeas", name: "Chickpeas (tinned)", category: "PANTRY", kcal: 139, protein: 7.5, carbs: 21, fat: 2.6, fiber: 6.5, defaultUnit: "CAN", gramsPerUnit: { CAN: 240 }, costPer100g: 0.25 },
  { slug: "black-beans", name: "Black beans (tinned)", category: "PANTRY", kcal: 91, protein: 6, carbs: 15, fat: 0.5, fiber: 5.5, defaultUnit: "CAN", gramsPerUnit: { CAN: 240 }, costPer100g: 0.28 },
  { slug: "sweetcorn", name: "Sweetcorn", category: "PANTRY", kcal: 86, protein: 3.2, carbs: 19, fat: 1.2, fiber: 2.7, costPer100g: 0.25 },
  { slug: "olives", name: "Kalamata olives", category: "PANTRY", kcal: 115, protein: 0.8, carbs: 6, fat: 11, fiber: 3.2, costPer100g: 1.2 },
  { slug: "olive-oil", name: "Olive oil", category: "PANTRY", kcal: 884, protein: 0, carbs: 0, fat: 100, defaultUnit: "MILLILITRE", densityGPerMl: 0.92, gramsPerUnit: { TABLESPOON: 13.8, TEASPOON: 4.6 }, costPer100g: 0.7 },
  { slug: "sesame-oil", name: "Toasted sesame oil", category: "PANTRY", kcal: 884, protein: 0, carbs: 0, fat: 100, densityGPerMl: 0.92, gramsPerUnit: { TEASPOON: 4.6 }, costPer100g: 1.6 },
  { slug: "soy-sauce", name: "Light soy sauce", category: "PANTRY", kcal: 53, protein: 8, carbs: 4.9, fat: 0.6, densityGPerMl: 1.2, gramsPerUnit: { TABLESPOON: 18 }, costPer100g: 0.5 },
  { slug: "fish-sauce", name: "Fish sauce", category: "PANTRY", kcal: 35, protein: 5, carbs: 3.6, fat: 0, densityGPerMl: 1.2, gramsPerUnit: { TABLESPOON: 18 }, costPer100g: 0.9, isFish: true },
  { slug: "honey", name: "Honey", category: "PANTRY", kcal: 304, protein: 0.3, carbs: 82, fat: 0, densityGPerMl: 1.42, gramsPerUnit: { TABLESPOON: 21, TEASPOON: 7 }, costPer100g: 0.9 },
  { slug: "maple-syrup", name: "Maple syrup", category: "PANTRY", kcal: 260, protein: 0, carbs: 67, fat: 0.1, densityGPerMl: 1.33, gramsPerUnit: { TABLESPOON: 20 }, costPer100g: 1.5 },
  { slug: "sriracha", name: "Sriracha", category: "PANTRY", kcal: 93, protein: 1.9, carbs: 19, fat: 0.9, densityGPerMl: 1.1, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 0.8 },
  { slug: "gochujang", name: "Gochujang", category: "PANTRY", kcal: 214, protein: 5, carbs: 45, fat: 1.6, gramsPerUnit: { TABLESPOON: 18 }, costPer100g: 1.4 },
  { slug: "sweet-chilli", name: "Sweet chilli sauce", category: "PANTRY", kcal: 225, protein: 0.5, carbs: 55, fat: 0.3, densityGPerMl: 1.2, gramsPerUnit: { TABLESPOON: 20 }, costPer100g: 0.7 },
  { slug: "bbq-sauce", name: "BBQ sauce", category: "PANTRY", kcal: 172, protein: 0.8, carbs: 41, fat: 0.5, densityGPerMl: 1.2, gramsPerUnit: { TABLESPOON: 18 }, costPer100g: 0.6 },
  { slug: "ketchup", name: "Ketchup", category: "PANTRY", kcal: 102, protein: 1.3, carbs: 25, fat: 0.1, densityGPerMl: 1.14, gramsPerUnit: { TABLESPOON: 17 }, costPer100g: 0.35 },
  { slug: "light-mayo", name: "Light mayonnaise", category: "PANTRY", kcal: 250, protein: 1, carbs: 10, fat: 22.5, gramsPerUnit: { TABLESPOON: 15 }, costPer100g: 0.6 },
  { slug: "dijon", name: "Dijon mustard", category: "PANTRY", kcal: 66, protein: 4, carbs: 6, fat: 3.5, gramsPerUnit: { TABLESPOON: 15, TEASPOON: 5 }, costPer100g: 0.7 },
  { slug: "balsamic", name: "Balsamic vinegar", category: "PANTRY", kcal: 88, protein: 0.5, carbs: 17, fat: 0, densityGPerMl: 1.06, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 0.8 },
  { slug: "red-wine-vinegar", name: "Red wine vinegar", category: "PANTRY", kcal: 19, protein: 0, carbs: 0.3, fat: 0, densityGPerMl: 1.01, gramsPerUnit: { TABLESPOON: 15 }, costPer100g: 0.4 },
  { slug: "tahini", name: "Tahini", category: "PANTRY", kcal: 595, protein: 17, carbs: 21, fat: 54, fiber: 9, gramsPerUnit: { TABLESPOON: 15 }, costPer100g: 1.3 },
  { slug: "peanut-butter", name: "Peanut butter", category: "PANTRY", kcal: 588, protein: 25, carbs: 20, fat: 50, fiber: 6, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 0.8 },
  { slug: "pb-powder", name: "Powdered peanut butter", category: "PANTRY", kcal: 400, protein: 50, carbs: 33, fat: 11, fiber: 12, gramsPerUnit: { TABLESPOON: 12 }, costPer100g: 2.2 },
  { slug: "whey-protein", name: "Whey protein (vanilla)", category: "PANTRY", kcal: 380, protein: 78, carbs: 8, fat: 4, gramsPerUnit: { PIECE: 30 }, costPer100g: 2.8, aliases: ["protein powder"] },
  { slug: "coconut-milk-light", name: "Light coconut milk", category: "PANTRY", kcal: 73, protein: 0.7, carbs: 2, fat: 7, defaultUnit: "CAN", gramsPerUnit: { CAN: 400 }, densityGPerMl: 0.98, costPer100g: 0.3 },
  { slug: "red-curry-paste", name: "Thai red curry paste", category: "PANTRY", kcal: 110, protein: 2, carbs: 15, fat: 4.5, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 1.1 },
  { slug: "pesto", name: "Green pesto", category: "PANTRY", kcal: 450, protein: 5, carbs: 6, fat: 45, gramsPerUnit: { TABLESPOON: 16 }, costPer100g: 1.6 },
  { slug: "stock-cube", name: "Chicken stock cube", category: "PANTRY", kcal: 240, protein: 10, carbs: 24, fat: 12, defaultUnit: "PIECE", gramsPerUnit: { PIECE: 10 }, costPer100g: 1.5 },
  { slug: "almonds", name: "Almonds", category: "PANTRY", kcal: 579, protein: 21, carbs: 22, fat: 50, fiber: 12.5, gramsPerUnit: { HANDFUL: 30 }, costPer100g: 1.8 },
  { slug: "dark-chocolate", name: "Dark chocolate (85%)", category: "PANTRY", kcal: 592, protein: 10, carbs: 24, fat: 47, fiber: 12, costPer100g: 2.2 },
  { slug: "cocoa-powder", name: "Cocoa powder", category: "PANTRY", kcal: 228, protein: 20, carbs: 58, fat: 14, fiber: 33, gramsPerUnit: { TABLESPOON: 6 }, costPer100g: 1.4 },
  { slug: "baking-powder", name: "Baking powder", category: "PANTRY", kcal: 53, protein: 0, carbs: 28, fat: 0, gramsPerUnit: { TEASPOON: 4 }, costPer100g: 0.5 },
  { slug: "sweetener", name: "Granulated sweetener", category: "PANTRY", kcal: 0, protein: 0, carbs: 0, fat: 0, gramsPerUnit: { TABLESPOON: 12, TEASPOON: 4 }, costPer100g: 1.2 },
  { slug: "vanilla-extract", name: "Vanilla extract", category: "PANTRY", kcal: 288, protein: 0.1, carbs: 12.7, fat: 0.1, gramsPerUnit: { TEASPOON: 4.2 }, costPer100g: 4 },

  // -------------------------------------------------------------- frozen ---
  { slug: "peas", name: "Frozen peas", category: "FROZEN", kcal: 81, protein: 5.4, carbs: 14.5, fat: 0.4, fiber: 5.1, costPer100g: 0.2 },
  { slug: "frozen-berries", name: "Frozen mixed berries", category: "FROZEN", kcal: 48, protein: 0.8, carbs: 10, fat: 0.3, fiber: 3.5, costPer100g: 0.5 },
  { slug: "frozen-edamame", name: "Frozen edamame", category: "FROZEN", kcal: 121, protein: 12, carbs: 8.9, fat: 5.2, fiber: 5.2, costPer100g: 0.8 },

  // -------------------------------------------------------------- spices ---
  { slug: "salt", name: "Sea salt", category: "SPICES", kcal: 0, protein: 0, carbs: 0, fat: 0, gramsPerUnit: { TEASPOON: 6, PINCH: 0.4 }, costPer100g: 0.1 },
  { slug: "black-pepper", name: "Black pepper", category: "SPICES", kcal: 251, protein: 10, carbs: 64, fat: 3.3, fiber: 25, gramsPerUnit: { TEASPOON: 2.3, PINCH: 0.3 }, costPer100g: 2.5 },
  { slug: "smoked-paprika", name: "Smoked paprika", category: "SPICES", kcal: 282, protein: 14, carbs: 54, fat: 13, fiber: 35, gramsPerUnit: { TEASPOON: 2.3, TABLESPOON: 7 }, costPer100g: 2 },
  { slug: "paprika", name: "Sweet paprika", category: "SPICES", kcal: 282, protein: 14, carbs: 54, fat: 13, fiber: 35, gramsPerUnit: { TEASPOON: 2.3 }, costPer100g: 1.6 },
  { slug: "cumin", name: "Ground cumin", category: "SPICES", kcal: 375, protein: 18, carbs: 44, fat: 22, fiber: 11, gramsPerUnit: { TEASPOON: 2.1 }, costPer100g: 2 },
  { slug: "oregano", name: "Dried oregano", category: "SPICES", kcal: 265, protein: 9, carbs: 69, fat: 4.3, fiber: 42, gramsPerUnit: { TEASPOON: 1, TABLESPOON: 3 }, costPer100g: 3 },
  { slug: "garlic-powder", name: "Garlic powder", category: "SPICES", kcal: 331, protein: 17, carbs: 73, fat: 0.7, fiber: 9, gramsPerUnit: { TEASPOON: 3 }, costPer100g: 2.2 },
  { slug: "onion-powder", name: "Onion powder", category: "SPICES", kcal: 341, protein: 10, carbs: 79, fat: 1, fiber: 15, gramsPerUnit: { TEASPOON: 2.4 }, costPer100g: 2.2 },
  { slug: "chilli-flakes", name: "Chilli flakes", category: "SPICES", kcal: 318, protein: 12, carbs: 57, fat: 17, fiber: 27, gramsPerUnit: { TEASPOON: 1.8, PINCH: 0.3 }, costPer100g: 2.4 },
  { slug: "cinnamon", name: "Ground cinnamon", category: "SPICES", kcal: 247, protein: 4, carbs: 81, fat: 1.2, fiber: 53, gramsPerUnit: { TEASPOON: 2.6 }, costPer100g: 2.4 },
  { slug: "curry-powder", name: "Curry powder", category: "SPICES", kcal: 325, protein: 14, carbs: 56, fat: 14, fiber: 33, gramsPerUnit: { TEASPOON: 2 }, costPer100g: 2 },
  { slug: "italian-herbs", name: "Italian herb mix", category: "SPICES", kcal: 265, protein: 9, carbs: 69, fat: 4.3, fiber: 42, gramsPerUnit: { TEASPOON: 1, TABLESPOON: 3 }, costPer100g: 2.4 },
];
