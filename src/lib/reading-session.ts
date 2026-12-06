"use client";

import { library } from "@/content";
import { pickPassage, poolFor, type Selection } from "@/lib/picker";

/**
 * The reading session for this browser tab (sessionStorage): what the reader
 * chose on the home page and which passages they have already been given.
 * The legacy app kept this in memory; sessionStorage also survives a reload
 * and navigating between the home page and the reader.
 */

const SELECTION_KEY = "ss:selection";
const SEEN_KEY = "ss:seen";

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

/** Record that a passage was opened (also when opened from a link). */
export function markSeen(id: string) {
  const seen = getSeen();
  if (seen.has(id)) return;
  seen.add(id);
  write(SEEN_KEY, [...seen]);
}

/**
 * Remembers `selection` and returns the id of the passage to read next,
 * or null if the selection has no passages.
 */
export function choosePassage(selection: Selection, currentId: string | null = null): string | null {
  write(SELECTION_KEY, selection);
  const result = pickPassage(poolFor(library, selection), getSeen(), currentId);
  if (!result) return null;
  write(SEEN_KEY, [...result.seen]);
  return result.id;
}
