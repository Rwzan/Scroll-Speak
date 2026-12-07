/**
 * The reading trail behind Previous and Next (ARCHITECTURE.md §3.7, ADR-8):
 * the passages opened in this tab, in order, and where the reader is in it.
 * Like browser history: Previous steps back, Next steps forward through
 * passages already visited, and only then picks a new one.
 */

export type Trail = { ids: string[]; cursor: number };

export const EMPTY_TRAIL: Trail = { ids: [], cursor: -1 };

/** Keep the trail bounded. */
export const MAX_TRAIL = 50;

/** Records that `id` is now open. */
export function visit(trail: Trail, id: string): Trail {
  const { ids, cursor } = trail;
  if (ids[cursor] === id) return trail; // reload or re-render
  if (ids[cursor - 1] === id) return { ids, cursor: cursor - 1 }; // went back
  if (ids[cursor + 1] === id) return { ids, cursor: cursor + 1 }; // went forward
  // Somewhere new: drop anything ahead of the cursor, as browsers do.
  const next = [...ids.slice(0, cursor + 1), id].slice(-MAX_TRAIL);
  return { ids: next, cursor: next.length - 1 };
}

export function previousOf(trail: Trail): string | null {
  return trail.ids[trail.cursor - 1] ?? null;
}

export function forwardOf(trail: Trail): string | null {
  return trail.ids[trail.cursor + 1] ?? null;
}
