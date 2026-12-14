import type { Passage } from "@/lib/schemas/passage";

/** What the reader chose on the home page: a topic, optionally narrowed to one subtopic. */
export type Selection = {
  topicId: string;
  /** null = "Anything in <topic>". */
  subtopicId: string | null;
};

/** The pseudo-subtopic of passages other readers generated (ADR-28). */
export const READERS_SUBTOPIC = "from-readers";

/** What the picker needs from a passage: curated ones, or summaries of shared ones. */
export type PoolEntry = Pick<Passage, "id" | "topicId" | "subtopicId">;

/** Passage ids that belong to a selection, in library order. */
export function poolFor(library: readonly PoolEntry[], selection: Selection): string[] {
  return library
    .filter((p) => p.topicId === selection.topicId && (!selection.subtopicId || p.subtopicId === selection.subtopicId))
    .map((p) => p.id);
}

/**
 * Picks a random passage from `pool` that has not been seen yet and is not
 * the current one. When everything in the pool has been seen, the pool's
 * passages are forgotten and the cycle starts again (still avoiding the
 * current passage when possible). A port of the legacy choose().
 *
 * Returns the picked id and the updated seen set (the input is not changed).
 */
export function pickPassage(
  pool: readonly string[],
  seen: ReadonlySet<string>,
  currentId: string | null,
  random: () => number = Math.random,
): { id: string; seen: Set<string> } | null {
  if (pool.length === 0) return null;
  const next = new Set(seen);

  let fresh = pool.filter((id) => !next.has(id) && id !== currentId);
  if (fresh.length === 0) {
    pool.forEach((id) => next.delete(id));
    fresh = pool.filter((id) => id !== currentId);
    if (fresh.length === 0) fresh = [...pool];
  }

  const id = fresh[Math.min(Math.floor(random() * fresh.length), fresh.length - 1)];
  next.add(id);
  return { id, seen: next };
}

/**
 * The selection "Next" should continue from. A stored selection is used only
 * if the current passage belongs to it; otherwise (e.g. a passage opened from
 * a link) Next continues in the passage's whole topic.
 */
export function selectionFor(passage: Passage, stored: Selection | null): Selection {
  // A generated passage belongs to its topic's "From readers" group.
  const subtopicId = passage.subtopicId ?? (passage.source === "ai" ? READERS_SUBTOPIC : undefined);
  const fits =
    stored &&
    stored.topicId === passage.topicId &&
    (stored.subtopicId === null || stored.subtopicId === subtopicId);
  return fits ? stored : { topicId: passage.topicId, subtopicId: null };
}
