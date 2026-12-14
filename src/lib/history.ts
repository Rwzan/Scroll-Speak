"use client";

import { getPassage } from "@/content";
import { createLocalStore } from "@/lib/local-store";
import {
  addPassage,
  EMPTY_MY_PASSAGES,
  findPassage,
  MyPassages,
  removePassage,
} from "@/lib/my-passages";
import {
  EMPTY_HISTORY,
  History,
  recordCompletion,
  recordProgress,
  recordQuiz,
  type ReadingRecord,
} from "@/lib/progress";
import type { Passage } from "@/lib/schemas/passage";
import { parseData, type SyncedData } from "@/lib/sync";
import { EMPTY_WORDS, removeWord, reviewWord, saveWord, WordList, type NewWord } from "@/lib/words";

/**
 * One API for the reader's history, quiz scores, word list and generated
 * passages (ARCHITECTURE.md §3.7). Everything is kept in localStorage; for a
 * signed-in reader, history and words are also synced with the server
 * (startSync, ADR-30), so components never need to know.
 */

const historyStore = createLocalStore<History>("ss:history", (raw) => History.parse(raw), EMPTY_HISTORY);
const wordStore = createLocalStore<WordList>("ss:words", (raw) => WordList.parse(raw), EMPTY_WORDS);
const passageStore = createLocalStore<MyPassages>("ss:passages", (raw) => MyPassages.parse(raw), EMPTY_MY_PASSAGES);

export const useHistory = historyStore.useValue;
export const useWordList = wordStore.useValue;
export const useMyPassages = passageStore.useValue;

export function saveCompletion(record: ReadingRecord) {
  historyStore.update((h) => recordCompletion(h, record));
}

export function saveProgress(passageId: string, progress: number) {
  historyStore.update((h) => recordProgress(h, passageId, progress, new Date()));
}

export function saveQuizAnswer(passageId: string, correct: boolean) {
  historyStore.update((h) => recordQuiz(h, passageId, correct));
}

export function addWord(word: NewWord) {
  wordStore.update((list) => saveWord(list, word, new Date()));
}

export function deleteWord(term: string) {
  wordStore.update((list) => removeWord(list, term));
}

export function recordReview(term: string, knew: boolean) {
  wordStore.update((list) => reviewWord(list, term, knew, new Date()));
}

export function keepPassage(passage: Passage) {
  passageStore.update((list) => addPassage(list, passage, new Date()));
}

export function forgetPassage(id: string) {
  passageStore.update((list) => removePassage(list, id));
}

/** A curated passage, or one this browser generated. */
export function lookUpPassage(id: string, mine: MyPassages = passageStore.read()): Passage | undefined {
  return getPassage(id) ?? findPassage(mine, id);
}

// ── Syncing a signed-in reader's history and words (ADR-30) ─────────────────

const PUSH_DELAY_MS = 1500;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Keeps this browser and the account in step: sends this browser's copy, the
 * server merges it with what it has (other devices included) and answers
 * with the result, which replaces the local copy. Runs now, shortly after
 * every change, and when the tab comes back into view. Returns a stop function.
 */
export function startSync(): () => void {
  let stopped = false;
  let timer = 0;
  let applying = false;
  let inFlight: Promise<void> | null = null;

  const exchange = async () => {
    const local: SyncedData = { history: historyStore.read(), words: wordStore.read() };
    const res = await fetch("/api/me/data", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(local),
    });
    const merged = res.ok ? parseData(await res.json()) : null;
    if (!merged || stopped) return;
    applying = true; // our own writes are not new changes to send
    try {
      if (!same(merged.history, historyStore.read())) historyStore.write(merged.history);
      if (!same(merged.words, wordStore.read())) wordStore.write(merged.words);
    } finally {
      applying = false;
    }
  };

  const sync = () => {
    if (stopped) return;
    // One at a time; a change during a sync is sent by the next one.
    inFlight = (inFlight ?? Promise.resolve())
      .then(exchange)
      .catch(() => {}) // offline: the next change or visit retries
      .finally(() => (inFlight = null));
  };
  const soon = () => {
    if (applying || stopped) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(sync, PUSH_DELAY_MS);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") sync();
  };

  const unsubscribe = [historyStore.subscribe(soon), wordStore.subscribe(soon)];
  document.addEventListener("visibilitychange", onVisible);
  sync();

  return () => {
    stopped = true;
    window.clearTimeout(timer);
    unsubscribe.forEach((u) => u());
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** After signing out or deleting the account: the account's copy leaves this browser. */
export function clearSyncedData() {
  historyStore.write(EMPTY_HISTORY);
  wordStore.write(EMPTY_WORDS);
}
