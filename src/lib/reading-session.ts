"use client";

import { library } from "@/content";
import { pickPassage, poolFor, type Selection } from "@/lib/picker";
import { sharedPool } from "@/lib/shared-library";
import { EMPTY_TRAIL, forwardOf, previousOf, visit, type Trail } from "@/lib/trail";

/**
 * The reading session for this browser tab (sessionStorage, ADR-7): what the
 * reader chose on the home page, the passages already given (no repeats until
 * all were read), and the trail behind Previous / Next.
 */

const SELECTION_KEY = "ss:selection";
const SEEN_KEY = "ss:seen";
const TRAIL_KEY = "ss:trail";
const RESUME_KEY = "ss:resume";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback; // storage blocked or bad JSON
  }
}

function write(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: the session just isn't remembered
  }
}

export function getSelection(): Selection | null {
  const s = read<Selection | null>(SELECTION_KEY, null);
  return s && typeof s.topicId === "string" ? { topicId: s.topicId, subtopicId: s.subtopicId ?? null } : null;
}

function getSeen(): Set<string> {
  const ids = read<unknown>(SEEN_KEY, []);
  return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : []);
}

function getTrail(): Trail {
  const t = read<Trail>(TRAIL_KEY, EMPTY_TRAIL);
  return Array.isArray(t?.ids) && Number.isInteger(t?.cursor) ? t : EMPTY_TRAIL;
}

/** Remembers what Next should stay in, without picking (a passage chosen by title). */
export function setSelection(selection: Selection) {
  write(SELECTION_KEY, selection);
}

/** Call when a passage opens (also from a link): marks it seen and moves the trail. */
export function openPassage(id: string) {
  const seen = getSeen();
  if (!seen.has(id)) write(SEEN_KEY, [...seen, id]);
  write(TRAIL_KEY, visit(getTrail(), id));
}

/**
 * The passage before `id` in the trail, as it will be once `id` is open
 * (pure: safe to call during render).
 */
export function previousFor(id: string): string | null {
  return previousOf(visit(getTrail(), id));
}

/**
 * Remembers `selection` and returns the passage to read next: the one ahead
 * in the trail if the reader went back, otherwise a new pick. Null if the
 * selection has no passages.
 */
export function choosePassage(selection: Selection, currentId: string | null = null): string | null {
  write(SELECTION_KEY, selection);
  if (currentId) {
    const forward = forwardOf(getTrail());
    if (forward) return forward;
  }
  // Curated passages and the shared ones other readers generated (ADR-28).
  const result = pickPassage(poolFor([...library, ...sharedPool()], selection), getSeen(), currentId);
  if (!result) return null;
  write(SEEN_KEY, [...result.seen]);
  return result.id;
}

/** "Continue reading": the next time this passage opens, start at `progress`. */
export function requestResume(passageId: string, progress: number) {
  write(RESUME_KEY, { passageId, progress });
}

/** The start point requested for this passage (0 if none). Does not clear it. */
export function peekResume(passageId: string): number {
  const r = read<{ passageId?: string; progress?: number } | null>(RESUME_KEY, null);
  if (r?.passageId !== passageId || typeof r.progress !== "number") return 0;
  return Math.min(Math.max(r.progress, 0), 1);
}

/** Clears a resume request once the reader has used it. */
export function clearResume() {
  try {
    window.sessionStorage.removeItem(RESUME_KEY);
  } catch {
    // ignore
  }
}
