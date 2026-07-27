/**
 * Database seed.
 *
 * Creates the canonical ingredient table, the starter recipe library, and a
 * demo account pre-configured for the profile in PLAN.md §2 — so `npm run
 * db:seed && npm run dev` gives you a fully populated, usable app rather than a
 * set of empty states.
 *
 * Idempotent: every write is an upsert keyed on a natural key, so it can be run
 * repeatedly against an existing database without duplicating anything.
 */

import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { INGREDIENTS } from "./seed-data/ingredients";
import { RECIPES } from "./seed-data/recipes";
import { computeRecipeNutrition } from "../src/lib/nutrition/recipe";
import { calculateTargets } from "../src/lib/nutrition/targets";

const db = new PrismaClient();

const DEMO_EMAIL = "you@mise.app";
const DEMO_PASSWORD = "mise1234";

async function main() {
  console.log("→ Seeding ingredients…");
  const ingredientBySlug = new Map<string, Awaited<ReturnType<typeof db.ingredient.upsert>>>();

  for (const seed of INGREDIENTS) {
    const data = {
      name: seed.name,
      aliases: seed.aliases ?? [],
      category: seed.category,
      kcalPer100g: seed.kcal,
      proteinPer100g: seed.protein,
      carbsPer100g: seed.carbs,
      fatPer100g: seed.fat,
      fiberPer100g: seed.fiber ?? 0,
      defaultUnit: seed.defaultUnit ?? "GRAM",
      gramsPerUnit: (seed.gramsPerUnit ?? null) as Prisma.InputJsonValue,
      densityGPerMl: seed.densityGPerMl ?? null,
      costPer100g: seed.costPer100g ?? null,
      isFish: seed.isFish ?? false,
    };

    const ingredient = await db.ingredient.upsert({
      where: { slug: seed.slug },
      create: { slug: seed.slug, ...data },
      update: data,
    });
    ingredientBySlug.set(seed.slug, ingredient);
  }
  console.log(`  ${ingredientBySlug.size} ingredients`);

  console.log("→ Seeding recipes…");
  let recipeCount = 0;

  for (const seed of RECIPES) {
    // Resolve ingredient references first so a typo in a slug fails loudly at
    // seed time rather than producing a recipe with silently missing macros.
    const resolved = seed.ingredients.map(([slug, quantity, unit, note, optional]) => {
      const ingredient = ingredientBySlug.get(slug);
      if (!ingredient) {
        throw new Error(`Recipe "${seed.slug}" references unknown ingredient "${slug}"`);
      }
      return { ingredient, quantity, unit, note, optional: optional ?? false };
    });

    const nutrition = computeRecipeNutrition(
      resolved.map((r) => ({
        quantity: r.quantity,
        unit: r.unit,
        ingredient: {
          kcalPer100g: r.ingredient.kcalPer100g,
          proteinPer100g: r.ingredient.proteinPer100g,
          carbsPer100g: r.ingredient.carbsPer100g,
          fatPer100g: r.ingredient.fatPer100g,
          fiberPer100g: r.ingredient.fiberPer100g,
          isFish: r.ingredient.isFish,
          gramsPerUnit: r.ingredient.gramsPerUnit as Record<string, number> | null,
          densityGPerMl: r.ingredient.densityGPerMl,
          defaultUnit: r.ingredient.defaultUnit,
        },
      })),
      seed.servings,
    );

    if (nutrition.unresolved > 0) {
      console.warn(
        `  ! "${seed.title}" has ${nutrition.unresolved} ingredient(s) that can't convert to grams — macros are an undercount.`,
      );
    }

    const recipeData = {
      title: seed.title,
      subtitle: seed.subtitle ?? null,
      description: seed.description,
      servings: seed.servings,
      prepMinutes: seed.prepMinutes,
      cookMinutes: seed.cookMinutes,
      difficulty: seed.difficulty,
      cuisine: seed.cuisine,
      mealTypes: seed.mealTypes,
      tags: seed.tags,
      equipment: seed.equipment,
      accent: seed.accent,
      origin: "SEED" as const,
      sourceName: seed.sourceName ?? null,
      isPublic: true,
      kcal: nutrition.kcal,
      proteinG: nutrition.proteinG,
      carbsG: nutrition.carbsG,
      fatG: nutrition.fatG,
      fiberG: nutrition.fiberG,
      containsFish: nutrition.containsFish,
    };

    const recipe = await db.recipe.upsert({
      where: { slug: seed.slug },
      create: { slug: seed.slug, ...recipeData },
      update: recipeData,
    });

    // Replace children wholesale — simpler and safer than diffing, and this
    // only runs at seed time.
    await db.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
    await db.recipeStep.deleteMany({ where: { recipeId: recipe.id } });

    await db.recipeIngredient.createMany({
      data: resolved.map((r, index) => ({
        recipeId: recipe.id,
        ingredientId: r.ingredient.id,
        quantity: r.quantity,
        unit: r.unit,
        note: r.note ?? null,
        optional: r.optional,
        sortOrder: index,
      })),
    });

    await db.recipeStep.createMany({
      data: seed.steps.map(([text, timerSeconds], index) => ({
        recipeId: recipe.id,
        index,
        text,
        timerSeconds: timerSeconds ?? null,
      })),
    });

    recipeCount += 1;
  }
  console.log(`  ${recipeCount} recipes`);

  console.log("→ Seeding demo account…");
  const user = await db.user.upsert({
    where: { email: DEMO_EMAIL },
    create: {
      email: DEMO_EMAIL,
      name: "Alex",
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
    },
    update: {},
  });

  const profileData = {
    heightCm: 177,
    sex: "MALE" as const,
    birthYear: new Date().getFullYear() - 30,
    activityLevel: "HIGH" as const,
    goal: "RECOMP" as const,
    unitSystem: "METRIC" as const,
    startWeightKg: 71.5,
    targetWeightKg: 75,
    targetBodyFatPct: 12.5,
    currentBodyFatPct: 16,
    stepGoal: 10000,
    waterGoalMl: 3000,
    trainingDays: 7,
    focusAreas: ["Flat stomach", "Bigger chest", "Bigger glutes", "V-taper"],
    // The preference that matters most: no fish, *except* hake.
    dislikedIngredients: ["fish"],
    allowedExceptions: ["hake"],
    lovedIngredients: [
      "chicken", "turkey", "lean beef", "eggs", "philadelphia",
      "mozzarella", "feta", "pasta", "rice", "potatoes",
    ],
    preferredCuisines: ["Greek", "Italian", "Asian", "American"],
    preferredEquipment: ["air-fryer", "thermomix"],
    dietaryTags: ["high-protein"],
    onboardedAt: new Date(),
  };

  await db.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...profileData },
    update: profileData,
  });

  // --- Nutrition target -----------------------------------------------------
  const targets = calculateTargets({
    weightKg: 71.5,
    heightCm: 177,
    age: 30,
    sex: "MALE",
    activityLevel: "HIGH",
    goal: "RECOMP",
    bodyFatPct: 16,
  });

  const effectiveFrom = startOfDay(daysAgo(30));
  await db.nutritionTarget.deleteMany({ where: { userId: user.id } });
  await db.nutritionTarget.create({
    data: {
      userId: user.id,
      effectiveFrom,
      strategy: "RECOMP",
      calories: targets.calories,
      proteinG: targets.proteinG,
      carbsG: targets.carbsG,
      fatG: targets.fatG,
      fiberG: targets.fiberG,
      rationale: { rationale: targets.rationale, bmr: targets.bmr, tdee: targets.tdee },
    },
  });
  console.log(
    `  targets: ${targets.calories} kcal · ${targets.proteinG}P / ${targets.carbsG}C / ${targets.fatG}F`,
  );

  // --- Collections ----------------------------------------------------------
  const allRecipes = await db.recipe.findMany({ select: { id: true, slug: true, tags: true, cuisine: true } });
  const bySlug = new Map(allRecipes.map((r) => [r.slug, r.id]));

  const COLLECTIONS: Array<{
    slug: string; name: string; description: string; accent: string; recipes: string[];
  }> = [
    {
      slug: "air-fryer-favourites", name: "Air Fryer Favourites",
      description: "Everything that comes out crisp in under twenty minutes.", accent: "saffron",
      recipes: ["air-fryer-katsu-chicken-curry", "honey-sriracha-chicken-rice", "hake-goujon-wraps", "buffalo-chicken-loaded-potato", "air-fryer-breakfast-hash", "air-fryer-crispy-chickpeas"],
    },
    {
      slug: "greek-week", name: "Greek Week",
      description: "A week of lemon, oregano and feta.", accent: "sage",
      recipes: ["chicken-souvlaki-bowls", "greek-chicken-orzo-salad", "chicken-gyros", "baked-hake-lemon-potatoes", "proper-tzatziki"],
    },
    {
      slug: "protein-pasta", name: "Protein Pasta",
      description: "Bowls of pasta that still land 45g of protein.", accent: "clay",
      recipes: ["philadelphia-chicken-bacon-pasta", "turkey-meatballs-protein-pasta", "thermomix-tomato-mozzarella-chicken-pasta", "cheeseburger-pasta"],
    },
    {
      slug: "best-burgers-and-wraps", name: "Best Burgers & Wraps",
      description: "Handheld, high protein, no compromise.", accent: "saffron",
      recipes: ["smash-burgers", "chicken-club-sandwich", "chicken-fajita-loaded-wraps", "turkey-philadelphia-wrap", "hake-goujon-wraps", "high-protein-burger-sauce"],
    },
    {
      slug: "high-protein-desserts", name: "High-Protein Desserts",
      description: "Pudding that works with the plan instead of against it.", accent: "plum",
      recipes: ["protein-chocolate-mousse", "protein-cookie-dough", "protein-banana-bread-oats", "cinnamon-protein-baked-oats"],
    },
    {
      slug: "sunday-meal-prep", name: "Sunday Meal Prep",
      description: "Cook once, eat well all week.", accent: "olive",
      recipes: ["greek-chicken-orzo-salad", "chicken-souvlaki-bowls", "turkey-meatballs-protein-pasta", "gochujang-beef-bowls", "chicken-shawarma-tray-bake", "harissa-chicken-couscous"],
    },
    {
      slug: "asian-week", name: "Asian Week",
      description: "Katsu, gochujang, red curry and a proper stir fry.", accent: "slate",
      recipes: ["air-fryer-katsu-chicken-curry", "gochujang-beef-bowls", "thai-red-curry-chicken", "beef-black-bean-stir-fry", "honey-sriracha-chicken-rice"],
    },
    {
      slug: "date-night", name: "Date Night",
      description: "Worth opening something decent for.", accent: "clay",
      recipes: ["steak-garlic-potatoes-asparagus", "aubergine-mozzarella-parmigiana", "baked-hake-lemon-potatoes", "protein-chocolate-mousse"],
    },
  ];

  await db.collection.deleteMany({ where: { userId: user.id } });
  for (const [index, seed] of COLLECTIONS.entries()) {
    const collection = await db.collection.create({
      data: {
        userId: user.id,
        slug: seed.slug,
        name: seed.name,
        description: seed.description,
        accent: seed.accent,
        sortOrder: index,
      },
    });

    await db.collectionRecipe.createMany({
      data: seed.recipes
        .map((slug, order) => ({ id: bySlug.get(slug), order }))
        .filter((r): r is { id: string; order: number } => Boolean(r.id))
        .map((r) => ({ collectionId: collection.id, recipeId: r.id, sortOrder: r.order })),
    });
  }
  console.log(`  ${COLLECTIONS.length} collections`);

  // --- A week of planned meals ---------------------------------------------
  // Seeding the planner means the dashboard, macro rollups and grocery
  // generation all have something real to display on first run.
  const breakfast = ["cinnamon-protein-baked-oats", "chorizo-feta-breakfast-wrap", "berry-protein-yogurt-bowl", "air-fryer-breakfast-hash"];
  const lunch = ["greek-chicken-orzo-salad", "chicken-club-sandwich", "turkey-philadelphia-wrap", "harissa-chicken-couscous", "buffalo-chicken-loaded-potato"];
  const dinner = ["air-fryer-katsu-chicken-curry", "philadelphia-chicken-bacon-pasta", "chicken-souvlaki-bowls", "gochujang-beef-bowls", "smash-burgers", "thai-red-curry-chicken", "turkey-meatballs-protein-pasta"];
  const snack = ["protein-chocolate-mousse", "air-fryer-crispy-chickpeas", "berry-protein-yogurt-bowl", "protein-cookie-dough"];

  await db.mealPlanEntry.deleteMany({ where: { userId: user.id } });

  const planRows: Prisma.MealPlanEntryCreateManyInput[] = [];
  for (let offset = -3; offset <= 6; offset++) {
    const date = startOfDay(daysFromNow(offset));
    const isPast = offset < 0;

    const slots: Array<[string[], "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK"]> = [
      [breakfast, "BREAKFAST"],
      [lunch, "LUNCH"],
      [dinner, "DINNER"],
      [snack, "SNACK"],
    ];

    for (const [pool, slot] of slots) {
      const slug = pool[Math.abs(offset * 3 + slot.length) % pool.length]!;
      const recipeId = bySlug.get(slug);
      if (!recipeId) continue;
      planRows.push({
        userId: user.id,
        date,
        slot,
        recipeId,
        servings: 1,
        // Past days are marked eaten so the dashboard has real history.
        eaten: isPast,
        eatenAt: isPast ? date : null,
      });
    }
  }
  await db.mealPlanEntry.createMany({ data: planRows });
  console.log(`  ${planRows.length} planned meals`);

  // --- Pantry ---------------------------------------------------------------
  await db.pantryItem.deleteMany({ where: { userId: user.id } });
  const pantrySeed: Array<[string, number, "GRAM" | "PIECE" | "MILLILITRE" | "CAN", string]> = [
    ["basmati-rice", 1200, "GRAM", "Cupboard"],
    ["pasta", 900, "GRAM", "Cupboard"],
    ["oats", 800, "GRAM", "Cupboard"],
    ["olive-oil", 700, "MILLILITRE", "Cupboard"],
    ["greek-yogurt-0", 500, "GRAM", "Fridge"],
    ["eggs", 12, "PIECE", "Fridge"],
    ["philadelphia-light", 180, "GRAM", "Fridge"],
    ["chopped-tomatoes", 3, "CAN", "Cupboard"],
    ["peas", 500, "GRAM", "Freezer"],
    ["whey-protein", 900, "GRAM", "Cupboard"],
    ["smoked-paprika", 60, "GRAM", "Spice rack"],
    ["soy-sauce", 250, "MILLILITRE", "Cupboard"],
  ];
  await db.pantryItem.createMany({
    data: pantrySeed
      .map(([slug, quantity, unit, location]) => {
        const ingredient = ingredientBySlug.get(slug);
        if (!ingredient) return null;
        return {
          userId: user.id,
          ingredientId: ingredient.id,
          name: ingredient.name,
          quantity,
          unit,
          category: ingredient.category,
          location,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null),
  });

  // --- Body measurements + daily logs ---------------------------------------
  // Twelve weeks of gently trending data so the progress charts are meaningful
  // rather than a single lonely point.
  await db.bodyMeasurement.deleteMany({ where: { userId: user.id } });
  await db.dailyLog.deleteMany({ where: { userId: user.id } });

  const measurements: Prisma.BodyMeasurementCreateManyInput[] = [];
  for (let week = 12; week >= 0; week--) {
    const t = (12 - week) / 12;
    // A little noise, because perfectly smooth data looks fake and hides how
    // the charts behave with real scatter.
    const noise = (seed: number) => (Math.sin(seed * 12.9898) * 43758.5453) % 1;
    measurements.push({
      userId: user.id,
      takenAt: startOfDay(daysAgo(week * 7)),
      weightKg: round1(74.2 - t * 2.7 + noise(week) * 0.4),
      bodyFatPct: round1(19.4 - t * 3.4 + noise(week + 5) * 0.25),
      chestCm: round1(99 + t * 2.4),
      waistCm: round1(84.5 - t * 4.2),
      hipsCm: round1(95 + t * 1.1),
      leftArmCm: round1(34.2 + t * 1.2),
      rightArmCm: round1(34.5 + t * 1.2),
      thighCm: round1(56 + t * 1.6),
      shoulderCm: round1(116 + t * 2.8),
    });
  }
  await db.bodyMeasurement.createMany({ data: measurements });

  const logs: Prisma.DailyLogCreateManyInput[] = [];
  for (let day = 45; day >= 0; day--) {
    const wobble = Math.abs(Math.sin(day * 1.7));
    logs.push({
      userId: user.id,
      date: startOfDay(daysAgo(day)),
      waterMl: Math.round(2200 + wobble * 1200),
      steps: Math.round(8200 + wobble * 4200),
      caloriesBurned: Math.round(420 + wobble * 260),
      trained: day % 7 !== 6,
      weightKg: round1(72.4 - (45 - day) * 0.012 + wobble * 0.3),
    });
  }
  await db.dailyLog.createMany({ data: logs });

  // --- Reminders ------------------------------------------------------------
  await db.reminder.deleteMany({ where: { userId: user.id } });
  await db.reminder.createMany({
    data: [
      { userId: user.id, kind: "water", label: "Drink some water", timeOfDay: "10:30", daysOfWeek: [] },
      { userId: user.id, kind: "meal", label: "Lunch", timeOfDay: "13:00", daysOfWeek: [1, 2, 3, 4, 5] },
      { userId: user.id, kind: "shopping", label: "Do the shop", timeOfDay: "18:00", daysOfWeek: [5] },
      { userId: user.id, kind: "meal-prep", label: "Meal prep session", timeOfDay: "11:00", daysOfWeek: [0] },
    ],
  });

  console.log("\n✓ Seed complete");
  console.log(`  Sign in with  ${DEMO_EMAIL}  /  ${DEMO_PASSWORD}`);
}

// ---------------------------------------------------------------- helpers ---

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}
function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

main()
  .then(async () => {
    await db.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
