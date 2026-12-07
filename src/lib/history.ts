"use client";

import { createLocalStore } from "@/lib/local-store";
import { EMPTY_HISTORY, History, recordCompletion, recordProgress, type ReadingRecord } from "@/lib/progress";
import { EMPTY_WORDS, removeWord, reviewWord, saveWord, WordList, type NewWord } from "@/lib/words";

/**
 * One API for the reader's history and word list (ARCHITECTURE.md §3.7).
 * Today: localStorage, for everyone. Phase 7 adds server storage for signed-in
 * users behind these same functions, so components do not change.
 */

const historyStore = createLocalStore<History>("ss:history", (raw) => History.parse(raw), EMPTY_HISTORY);
const wordStore = createLocalStore<WordList>("ss:words", (raw) => WordList.parse(raw), EMPTY_WORDS);

export const useHistory = historyStore.useValue;
export const useWordList = wordStore.useValue;

export function saveCompletion(record: ReadingRecord) {
  historyStore.update((h) => recordCompletion(h, record));
}

export function saveProgress(passageId: string, progress: number) {
  historyStore.update((h) => recordProgress(h, passageId, progress, new Date()));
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
