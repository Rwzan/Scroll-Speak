import type { PassageLength } from "@/lib/schemas/passage";

/**
 * Targets for each passage length, set from the curated library (32 passages,
 * 71–100 words each, one paragraph). ARCHITECTURE.md §2.2.
 * Not server-only: the generate form (Phase 6) shows "about 85 words".
 */
export type LengthTarget = {
  words: number;
  paragraphs: number;
  vocabulary: { min: number; max: number };
};

export const LENGTHS: Record<PassageLength, LengthTarget> = {
  short: { words: 60, paragraphs: 1, vocabulary: { min: 3, max: 3 } },
  standard: { words: 85, paragraphs: 1, vocabulary: { min: 3, max: 3 } },
  long: { words: 140, paragraphs: 2, vocabulary: { min: 4, max: 5 } },
};

/** How far the word count may drift from the target (±25%). */
export const WORD_TOLERANCE = 0.25;

export function wordRange(length: PassageLength): { min: number; max: number } {
  const { words } = LENGTHS[length];
  return { min: Math.floor(words * (1 - WORD_TOLERANCE)), max: Math.ceil(words * (1 + WORD_TOLERANCE)) };
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
