import { z } from "zod";

/**
 * The personal word list ("My words") and its review schedule: a small
 * Leitner system. A word you know moves up a box and comes back later; a word
 * you miss goes back to box 1. Pure functions; storage in lib/history.ts.
 * (ARCHITECTURE.md §3.7)
 */

export const SavedWord = z.object({
  term: z.string().min(1),
  definition: z.string().optional(),
  arabic: z.string().optional(),
  /** Where it was saved from. */
  passageId: z.string(),
  /** Saved from the vocabulary cards, or a word missed in "Check me". */
  source: z.enum(["vocabulary", "missed"]),
  savedAt: z.string(),
  /** Leitner box, 1–5. */
  box: z.number().int().min(1).max(5),
  /** ISO time the word is next due for review. */
  dueAt: z.string(),
  reviews: z.number().int().min(0),
});

export const WordList = z.object({ v: z.literal(1), words: z.array(SavedWord) });

export type SavedWord = z.infer<typeof SavedWord>;
export type WordList = z.infer<typeof WordList>;

export const EMPTY_WORDS: WordList = { v: 1, words: [] };

/** Days until the next review, by box. Box 1 is due again at once. */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14] as const;
export const MAX_BOX = 5;

const sameTerm = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function hasWord(list: WordList, term: string): boolean {
  return list.words.some((w) => sameTerm(w.term, term));
}

export type NewWord = Pick<SavedWord, "term" | "definition" | "arabic" | "passageId" | "source">;

/** Adds a word, due now. Saving a word that is already there changes nothing. */
export function saveWord(list: WordList, word: NewWord, now: Date): WordList {
  if (hasWord(list, word.term)) return list;
  const iso = now.toISOString();
  return {
    ...list,
    words: [...list.words, { ...word, term: word.term.trim(), savedAt: iso, box: 1, dueAt: iso, reviews: 0 }],
  };
}

export function removeWord(list: WordList, term: string): WordList {
  return { ...list, words: list.words.filter((w) => !sameTerm(w.term, term)) };
}

/** Words due for review now, the longest-waiting first. */
export function dueWords(list: WordList, now: Date): SavedWord[] {
  const t = now.getTime();
  return list.words.filter((w) => new Date(w.dueAt).getTime() <= t).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/** Records one review: up a box if known, back to box 1 if not. */
export function reviewWord(list: WordList, term: string, knew: boolean, now: Date): WordList {
  return {
    ...list,
    words: list.words.map((w) => {
      if (!sameTerm(w.term, term)) return w;
      const box = knew ? Math.min(w.box + 1, MAX_BOX) : 1;
      const due = new Date(now);
      due.setDate(due.getDate() + BOX_INTERVAL_DAYS[box - 1]);
      return { ...w, box, dueAt: due.toISOString(), reviews: w.reviews + 1 };
    }),
  };
}
