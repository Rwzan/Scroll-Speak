import "server-only";
import { google } from "@ai-sdk/google";
import type { LanguageModel } from "ai";

export const DEFAULT_MODEL = "gemini-3.8-flash";

/**
 * The Gemini model, or null when no API key is set (the route then answers
 * 503 without touching the quota). @ai-sdk/google reads
 * GOOGLE_GENERATIVE_AI_API_KEY itself. Override the ID with GEMINI_MODEL.
 */
export function defaultModel(): LanguageModel | null {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) return null;
  return google(process.env.GEMINI_MODEL || DEFAULT_MODEL);
}
