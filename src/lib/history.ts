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
import { EMPTY_WORDS, removeWord, reviewWord, saveWord, WordList, type NewWord } from "@/lib/words";

/**
 * One API for the reader's history, quiz scores, word list and generated
 * passages (ARCHITECTURE.md §3.7). Today: localStorage, for everyone. Phase 7
 * adds server storage for signed-in users behind these same functions, so
 * components do not change.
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
