import { z } from "zod";
import { Passage } from "@/lib/schemas/passage";

/**
 * Passages this browser generated (ARCHITECTURE.md §3.5): kept so that a
 * refresh, Back, Previous or "Continue reading" opens the same passage
 * instead of generating a new one. Pure functions; storage is in
 * lib/history.ts. Phase 7 stores them on the server as well.
 */

export const SavedPassage = Passage.extend({ createdAt: z.string() });

export const MyPassages = z.object({
  v: z.literal(1),
  /** Newest first. */
  passages: z.array(SavedPassage),
});

export type SavedPassage = z.infer<typeof SavedPassage>;
export type MyPassages = z.infer<typeof MyPassages>;

/** Generated passages have UUID ids; curated ones have slugs. */
export function isGeneratedId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
}

export const EMPTY_MY_PASSAGES: MyPassages = { v: 1, passages: [] };

/** Enough for weeks of daily use; the oldest are dropped first. */
export const MAX_MY_PASSAGES = 60;

export function addPassage(list: MyPassages, passage: Passage, now: Date): MyPassages {
  const rest = list.passages.filter((p) => p.id !== passage.id);
  return { ...list, passages: [{ ...passage, createdAt: now.toISOString() }, ...rest].slice(0, MAX_MY_PASSAGES) };
}

export function removePassage(list: MyPassages, id: string): MyPassages {
  return { ...list, passages: list.passages.filter((p) => p.id !== id) };
}

export function findPassage(list: MyPassages, id: string): Passage | undefined {
  const found = list.passages.find((p) => p.id === id);
  if (!found) return undefined;
  const { createdAt: _createdAt, ...passage } = found;
  return passage;
}
