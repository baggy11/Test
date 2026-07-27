"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOnboardedUser } from "@/lib/auth/guards";
import {
  generateRequestSchema,
  importRequestSchema,
  improveRequestSchema,
  type AiRecipe,
} from "@/lib/ai/schemas";
import { generateRecipe, importRecipe, improveRecipe, resolveRecipe } from "@/lib/ai/service";
import { saveRecipe } from "./recipes";

export interface AiActionResult {
  ok: boolean;
  error?: string;
  warnings?: string[];
  slug?: string;
  unmatched?: string[];
  provider?: "llm" | "heuristic";
}

/** Records every AI call. AI output becomes durable user data, so provenance matters. */
async function audit(
  userId: string,
  kind: "GENERATE" | "IMPORT" | "IMPROVE",
  input: unknown,
  outcome: {
    status: "SUCCEEDED" | "FAILED";
    provider: string;
    output?: unknown;
    error?: string;
    resultRecipeId?: string;
    durationMs: number;
  },
) {
  await db.aiGeneration.create({
    data: {
      userId,
      kind,
      status: outcome.status,
      provider: outcome.provider,
      model: process.env.AI_MODEL ?? null,
      input: input as never,
      output: (outcome.output ?? null) as never,
      error: outcome.error ?? null,
      resultRecipeId: outcome.resultRecipeId ?? null,
      durationMs: outcome.durationMs,
    },
  });
}

/** Shared tail: resolve ingredients, persist, and report what couldn't be matched. */
async function persist(
  recipe: AiRecipe,
  meta: {
    origin: "AI_GENERATED" | "IMPORTED";
    sourceUrl?: string;
    sourceName?: string;
    sourcePlatform?: "WEBSITE" | "INSTAGRAM" | "TIKTOK" | "YOUTUBE" | "FACEBOOK" | "PINTEREST" | "PASTED";
  },
): Promise<{ error?: string; slug?: string; id?: string; unmatched: string[] }> {
  const { resolved, unmatched } = await resolveRecipe(recipe);

  if (resolved.length === 0) {
    return {
      error:
        "None of those ingredients could be matched to the food database, so the macros would be meaningless. Try rewording them with plainer names.",
      unmatched,
    };
  }

  const saved = await saveRecipe({
    title: recipe.title,
    subtitle: recipe.subtitle,
    description: recipe.description,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    difficulty: recipe.difficulty,
    cuisine: recipe.cuisine,
    mealTypes: recipe.mealTypes,
    tags: recipe.tags,
    equipment: recipe.equipment,
    ingredients: resolved,
    steps: recipe.steps,
    origin: meta.origin,
    sourceUrl: meta.sourceUrl,
    sourceName: meta.sourceName,
    sourcePlatform: meta.sourcePlatform,
  });

  if ("error" in saved && saved.error) return { error: saved.error, unmatched };
  return { slug: saved.slug, id: saved.id, unmatched };
}

// ---------------------------------------------------------------------------

export async function generateRecipeAction(input: unknown): Promise<AiActionResult> {
  const user = await requireOnboardedUser();
  const started = Date.now();

  const parsed = generateRequestSchema.safeParse({
    ...(input as object),
    // Preferences come from the profile, never from the client — the exclusion
    // must not be something a form can quietly drop.
    avoid: user.profile.dislikedIngredients,
    allowExceptions: user.profile.allowedExceptions,
  });

  if (!parsed.success) return { ok: false, error: "Check the values you entered." };

  const result = await generateRecipe(parsed.data);

  if (!result.data) {
    await audit(user.id, "GENERATE", parsed.data, {
      status: "FAILED",
      provider: result.provider,
      error: result.error,
      durationMs: Date.now() - started,
    });
    return {
      ok: false,
      error: result.error ?? "Couldn't put a recipe together from that. Try loosening a constraint.",
      warnings: result.warnings,
    };
  }

  const saved = await persist(result.data, { origin: "AI_GENERATED" });

  await audit(user.id, "GENERATE", parsed.data, {
    status: saved.error ? "FAILED" : "SUCCEEDED",
    provider: result.provider,
    output: result.data,
    error: saved.error,
    resultRecipeId: saved.id,
    durationMs: Date.now() - started,
  });

  if (saved.error) return { ok: false, error: saved.error, warnings: result.warnings };

  revalidatePath("/recipes");
  return {
    ok: true,
    slug: saved.slug,
    warnings: result.warnings,
    unmatched: saved.unmatched,
    provider: result.provider,
  };
}

export async function importRecipeAction(input: unknown): Promise<AiActionResult> {
  const user = await requireOnboardedUser();
  const started = Date.now();

  const parsed = importRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Paste a link or some text." };
  }

  const result = await importRecipe(parsed.data);

  if (!result.data) {
    await audit(user.id, "IMPORT", parsed.data, {
      status: "FAILED",
      provider: result.provider,
      error: result.error,
      durationMs: Date.now() - started,
    });
    return { ok: false, error: result.error, warnings: result.warnings };
  }

  const saved = await persist(result.data, {
    origin: "IMPORTED",
    sourceUrl: result.sourceUrl,
    sourceName: result.sourceUrl ? safeHostname(result.sourceUrl) : undefined,
    sourcePlatform: result.platform,
  });

  await audit(user.id, "IMPORT", parsed.data, {
    status: saved.error ? "FAILED" : "SUCCEEDED",
    provider: result.provider,
    output: result.data,
    error: saved.error,
    resultRecipeId: saved.id,
    durationMs: Date.now() - started,
  });

  if (saved.error) return { ok: false, error: saved.error, warnings: result.warnings };

  revalidatePath("/recipes");
  return {
    ok: true,
    slug: saved.slug,
    warnings: result.warnings,
    unmatched: saved.unmatched,
    provider: result.provider,
  };
}

export async function improveRecipeAction(input: unknown): Promise<AiActionResult> {
  const user = await requireOnboardedUser();
  const started = Date.now();

  const parsed = improveRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pick a recipe and a goal." };

  const result = await improveRecipe(parsed.data.recipeId, parsed.data.goal, {
    avoid: user.profile.dislikedIngredients,
    allowExceptions: user.profile.allowedExceptions,
  });

  if (!result.data) {
    await audit(user.id, "IMPROVE", parsed.data, {
      status: "FAILED",
      provider: result.provider,
      error: result.error,
      durationMs: Date.now() - started,
    });
    return { ok: false, error: result.error, warnings: result.warnings };
  }

  const saved = await persist(result.data, { origin: "AI_GENERATED" });

  await audit(user.id, "IMPROVE", parsed.data, {
    status: saved.error ? "FAILED" : "SUCCEEDED",
    provider: result.provider,
    output: result.data,
    error: saved.error,
    resultRecipeId: saved.id,
    durationMs: Date.now() - started,
  });

  if (saved.error) return { ok: false, error: saved.error, warnings: result.warnings };

  revalidatePath("/recipes");
  return {
    ok: true,
    slug: saved.slug,
    warnings: result.warnings,
    unmatched: saved.unmatched,
    provider: result.provider,
  };
}

function safeHostname(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}
