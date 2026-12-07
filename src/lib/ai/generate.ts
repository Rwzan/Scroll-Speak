import "server-only";
import { APICallError, generateText, Output, RetryError, type LanguageModel } from "ai";
import { GeneratedPassage, Passage, type GenerateRequest } from "@/lib/schemas/passage";
import { buildPrompt, SYSTEM_PROMPT } from "./prompts";
import { validatePassage } from "./validatePassage";

export type GenerateResult =
  | { ok: true; passage: Passage; attempts: number; model: string }
  | { ok: false; error: "generation_failed" | "generation_invalid"; attempts: number };

const ATTEMPTS = 2;
/** Longest one model call may take. */
const CALL_TIMEOUT_MS = 12_000;
/** The whole request, all calls together: inside the route's 30 s maxDuration. */
const TOTAL_BUDGET_MS = 26_000;
/** Not worth starting a call with less time than this left. */
const MIN_CALL_MS = 3_000;

/**
 * Asks the model for a passage and checks it (ARCHITECTURE.md §2.3, §2.5).
 *
 * - Two attempts: if the first passage fails the checks, the second prompt
 *   lists what was wrong (ADR-21). A thrown error also gets a second attempt.
 * - Models in order (ADR-23): when one is unavailable (overloaded, rate
 *   limited, a server error or too slow), the same attempt moves on to the
 *   next at once, and the rest of the request stays on it.
 */
export async function generatePassage(
  input: GenerateRequest,
  models: LanguageModel | LanguageModel[],
  options: { signal?: AbortSignal; newId?: () => string; now?: () => number } = {},
): Promise<GenerateResult> {
  const list = Array.isArray(models) ? models : [models];
  const newId = options.newId ?? (() => crypto.randomUUID());
  const now = options.now ?? Date.now;
  const deadline = now() + TOTAL_BUDGET_MS;
  const hasFallback = list.length > 1;

  let current = 0;
  let problems: string[] = [];
  let lastError: "generation_failed" | "generation_invalid" = "generation_failed";

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    while (current < list.length) {
      const left = deadline - now();
      if (options.signal?.aborted || left < MIN_CALL_MS) return { ok: false, error: lastError, attempts: attempt };
      const model = list[current];
      try {
        const { output } = await generateText({
          model,
          output: Output.object({ schema: GeneratedPassage }),
          system: SYSTEM_PROMPT,
          prompt: buildPrompt(input, problems),
          temperature: 0.8,
          // With a fallback, an overloaded model is left at once instead of retried.
          maxRetries: hasFallback && current < list.length - 1 ? 0 : 1,
          timeout: { totalMs: Math.min(CALL_TIMEOUT_MS, left) },
          abortSignal: options.signal,
          providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } },
        });
        problems = validatePassage(output, input.length);
        if (problems.length === 0) {
          const passage = Passage.parse({ ...output, id: newId(), topicId: input.topicId, source: "ai" });
          return { ok: true, passage, attempts: attempt, model: modelId(model) };
        }
        lastError = "generation_invalid";
        console.warn(`[generate] attempt ${attempt} (${modelId(model)}) unusable:`, problems);
        break; // next attempt, same model
      } catch (error) {
        lastError = "generation_failed";
        problems = [];
        // Name, HTTP status and message (e.g. 503 "high demand"). Never the prompt or the key.
        const e = error as { name?: string; statusCode?: number; message?: string };
        console.warn(
          `[generate] attempt ${attempt} (${modelId(model)}) failed: ${e?.name} ${e?.statusCode ?? ""} ${String(e?.message).slice(0, 200)}`,
        );
        if (isUnavailable(error) && current < list.length - 1) {
          current += 1; // same attempt, next model
          console.warn(`[generate] switching to ${modelId(list[current])}`);
          continue;
        }
        break; // next attempt, same model
      }
    }
  }
  return { ok: false, error: lastError, attempts: ATTEMPTS };
}

/** The model is busy or down rather than the request being wrong: worth trying another model. */
export function isUnavailable(error: unknown): boolean {
  if (RetryError.isInstance(error)) return isUnavailable(error.lastError);
  if (APICallError.isInstance(error)) {
    const status = error.statusCode ?? 0;
    return status === 429 || status >= 500 || error.isRetryable;
  }
  const name = (error as { name?: string })?.name ?? "";
  return /timeout/i.test(name) || name === "AbortError";
}

function modelId(model: LanguageModel): string {
  return typeof model === "string" ? model : model.modelId;
}
