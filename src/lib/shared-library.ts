"use client";

import { useMemo, useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import { READERS_SUBTOPIC, type PoolEntry } from "@/lib/picker";

/**
 * The shared library on the client (ADR-28): passages other readers
 * generated, fetched once per page load from /api/library. Passages this
 * browser reported are left out at once, before enough reports hide them
 * for everyone.
 */

export type SharedSummary = {
  id: string;
  topicId: string;
  title: string;
  subject?: string;
  createdAt: string;
};

const EMPTY: SharedSummary[] = [];
let items: SharedSummary[] = EMPTY;
let requested = false;
const listeners = new Set<() => void>();

function isSummary(x: unknown): x is SharedSummary {
  const s = x as SharedSummary;
  return typeof s?.id === "string" && typeof s.topicId === "string" && typeof s.title === "string";
}

function load() {
  if (requested) return;
  requested = true;
  fetch("/api/library")
    .then((res) => (res.ok ? res.json() : null))
    .then((body: { passages?: unknown } | null) => {
      if (!Array.isArray(body?.passages)) return;
      items = body.passages.filter(isSummary);
      listeners.forEach((l) => l());
    })
    .catch(() => {}); // the curated library works without it
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  load();
  return () => listeners.delete(onChange);
}

const reportedStore = createLocalStore<string[]>(
  "ss:reported",
  (raw) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []),
  [],
);

/** Shared passages, newest first, without those this browser reported. Empty on the server. */
export function useSharedLibrary(): SharedSummary[] {
  const all = useSyncExternalStore(subscribe, () => items, () => EMPTY);
  const reported = reportedStore.useValue();
  return useMemo(() => {
    if (reported.length === 0) return all;
    const hidden = new Set(reported);
    return all.filter((p) => !hidden.has(p.id));
  }, [all, reported]);
}

/** For the picker: shared passages as pool entries in the "From readers" subtopic. */
export function sharedPool(): PoolEntry[] {
  load();
  const hidden = new Set(reportedStore.read());
  return items.filter((p) => !hidden.has(p.id)).map((p) => ({ id: p.id, topicId: p.topicId, subtopicId: READERS_SUBTOPIC }));
}

export function markReported(id: string) {
  reportedStore.update((ids) => (ids.includes(id) ? ids : [...ids, id]));
}
