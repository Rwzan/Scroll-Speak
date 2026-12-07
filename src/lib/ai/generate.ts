import "server-only";
import { generateText, Output, type LanguageModel } from "ai";
import { GeneratedPassage, Passage, type GenerateRequest } from "@/lib/schemas/passage";
import { buildPrompt, SYSTEM_PROMPT } from "./prompts";
import { validatePassage } from "./validatePassage";

export type GenerateResult =
  | { ok: true; passage: Passage; attempts: number }
  | { ok: false; error: "generation_failed" | "generation_invalid"; attempts: number };

const ATTEMPTS = 2;
/** Leaves room inside the route's 30 s maxDuration for the retry's bookkeeping. */
const TIMEOUT_MS = 13_000;

/**
 * Asks the model for a passage and checks it (ARCHITECTURE.md §2.3, §2.5).
 * Two attempts: if the first is unusable, the second prompt lists what was
 * wrong. A thrown error (network, safety block, bad JSON) also gets a retry.
 */
export async function generatePassage(
  input: GenerateRequest,
  model: LanguageModel,
  options: { signal?: AbortSignal; newId?: () => string } = {},
): Promise<GenerateResult> {
  const newId = options.newId ?? (() => crypto.randomUUID());
  let problems: string[] = [];
  let lastError: "generation_failed" | "generation_invalid" = "generation_failed";

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (options.signal?.aborted) break;
    try {
      const { output } = await generateText({
        model,
        output: Output.object({ schema: GeneratedPassage }),
        system: SYSTEM_PROMPT,
        prompt: buildPrompt(input, problems),
        temperature: 0.8,
        maxRetries: 1,
        timeout: { totalMs: TIMEOUT_MS },
        abortSignal: options.signal,
        providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } },
      });
      problems = validatePassage(output, input.length);
      if (problems.length === 0) {
        const passage = Passage.parse({ ...output, id: newId(), topicId: input.topicId, source: "ai" });
        return { ok: true, passage, attempts: attempt };
      }
      lastError = "generation_invalid";
      console.warn(`[generate] attempt ${attempt} unusable: ${problems.length} problem(s)`, problems);
    } catch (error) {
      lastError = "generation_failed";
      problems = [];
      // Name, HTTP status and message (e.g. 503 "high demand", 400 bad key). Never the prompt or the key.
      const e = error as { name?: string; statusCode?: number; message?: string };
      console.warn(`[generate] attempt ${attempt} failed: ${e?.name} ${e?.statusCode ?? ""} ${String(e?.message).slice(0, 200)}`);
    }
  }
  return { ok: false, error: lastError, attempts: ATTEMPTS };
}
