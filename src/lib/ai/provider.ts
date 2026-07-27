import "server-only";

import { z } from "zod";
import { aiRecipeSchema, type AiRecipe } from "./schemas";

/**
 * Provider-agnostic LLM access.
 *
 * Deliberately built on plain `fetch` against the OpenAI chat-completions shape
 * rather than a vendor SDK. That shape is the de-facto standard — OpenAI, Groq,
 * Together, OpenRouter, Ollama and most self-hosted servers all speak it — so
 * switching providers is an env change rather than a dependency swap.
 */

export interface AiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function getAiConfig(): AiConfig | null {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    baseUrl: (process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.AI_MODEL ?? "gpt-4o-mini",
  };
}

export function isAiConfigured(): boolean {
  return getAiConfig() !== null;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

class AiError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
    this.name = "AiError";
  }
}

async function chat(
  config: AiConfig,
  messages: ChatMessage[],
  { timeoutMs = 45_000 } = {},
): Promise<string> {
  // A hung provider must not hang a Server Action indefinitely.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.7,
        // Ask for JSON at the protocol level where the provider supports it.
        // Providers that don't understand this field ignore it, and the schema
        // parse below is the real guarantee either way.
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      // 429 and 5xx are worth retrying; 4xx generally means our request is wrong.
      const retryable = response.status === 429 || response.status >= 500;
      throw new AiError(
        `AI provider returned ${response.status}: ${body.slice(0, 200)}`,
        retryable,
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new AiError("AI provider returned an empty response.", true);
    return content;
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new AiError("The AI provider took too long to respond.", true);
    }
    throw new AiError(
      error instanceof Error ? error.message : "Could not reach the AI provider.",
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls the model and parses the result against a schema.
 *
 * On a validation failure it retries **once**, feeding the validation error back
 * as an assistant turn. Malformed JSON is a routine outcome for a language
 * model, not an exception — one corrective round fixes the large majority of
 * cases, and beyond that the caller's heuristic fallback is faster and more
 * reliable than a third attempt.
 */
export async function completeStructured<S extends z.ZodTypeAny>(
  config: AiConfig,
  // Inferred from the schema rather than from a bare `z.ZodType<T>`: our schemas
  // use `.catch()` for resilience, which makes their input and output types
  // diverge, and inference through `ZodType<T>` then collapses to `unknown`.
  schema: S,
  systemPrompt: string,
  userPrompt: string,
): Promise<z.infer<S>> {
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat(config, messages);
    const json = extractJson(raw);

    if (json !== null) {
      const parsed = schema.safeParse(json);
      if (parsed.success) return parsed.data;

      if (attempt === 0) {
        messages.push(
          { role: "assistant", content: raw.slice(0, 4000) },
          {
            role: "user",
            content:
              `That did not match the required schema. Fix these problems and reply with corrected JSON only:\n` +
              parsed.error.issues
                .slice(0, 8)
                .map((issue) => `- ${issue.path.join(".") || "(root)"}: ${issue.message}`)
                .join("\n"),
          },
        );
        continue;
      }

      throw new AiError("The AI returned data that didn't match the expected shape.", false);
    }

    if (attempt === 0) {
      messages.push(
        { role: "assistant", content: raw.slice(0, 2000) },
        { role: "user", content: "Reply with valid JSON only — no prose, no code fences." },
      );
      continue;
    }

    throw new AiError("The AI response could not be parsed as JSON.", false);
  }

  throw new AiError("The AI response could not be parsed.", false);
}

/** Digs JSON out of a response that may be wrapped in prose or code fences. */
function extractJson(raw: string): unknown {
  const trimmed = raw.trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    // Fall through to the fence and brace-matching strategies.
  }

  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(trimmed);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // Keep going.
    }
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }

  return null;
}

export { aiRecipeSchema, type AiRecipe, AiError };
