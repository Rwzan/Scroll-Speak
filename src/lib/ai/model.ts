import "server-only";
import { google } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

export const DEFAULT_MODEL = "gemini-3.8-flash";
export const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";

/**
 * The models to try, in order: the primary, then a lighter fallback used when
 * the primary is overloaded or too slow (ADR-23). Empty when no API key is set
 * (the route then answers 503 without touching the quota).
 *
 * GEMINI_MODEL overrides the primary. GEMINI_FALLBACK_MODEL overrides the
 * fallback; set it to "none" to turn the fallback off.
 * @ai-sdk/google reads GOOGLE_GENERATIVE_AI_API_KEY itself.
 */
export function defaultModels(env: NodeJS.ProcessEnv = process.env): LanguageModel[] {
  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) return [];
  const primary = env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallback = env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
  const ids = fallback === "none" || fallback === primary ? [primary] : [primary, fallback];
  return ids.map((id) => google(id));
}
