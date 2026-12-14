import { History, MAX_READINGS, type InProgress, type ReadingRecord } from "@/lib/progress";
import { MAX_REMOVED, termKey, WordList, type RemovedWord, type SavedWord } from "@/lib/words";

/**
 * Merging a reader's data from two devices (ADR-30). Both the browser and the
 * server run these, so nothing is lost whichever side is behind:
 * - readings are only ever added: the union of both;
 * - a word's newer copy wins, and a removal wins over an older copy;
 * - "continue reading" is the newer place, unless that passage was finished since.
 * Pure functions.
 */

const readingKey = (r: ReadingRecord) => `${r.passageId}|${r.completedAt}`;

export function mergeHistory(a: History, b: History): History {
  const byKey = new Map<string, ReadingRecord>();
  for (const r of [...a.readings, ...b.readings]) {
    const seen = byKey.get(readingKey(r));
    if (!seen) {
      byKey.set(readingKey(r), r);
      continue;
    }
    const quizCorrect = seen.quizCorrect ?? r.quizCorrect;
    byKey.set(readingKey(r), {
      ...seen,
      saidCount: Math.max(seen.saidCount, r.saidCount),
      ...(quizCorrect !== undefined ? { quizCorrect } : {}),
    });
  }
  const readings = [...byKey.values()].sort((x, y) => x.completedAt.localeCompare(y.completedAt)).slice(-MAX_READINGS);
  return { v: 1, readings, inProgress: mergeInProgress(a.inProgress, b.inProgress, readings) };
}

function mergeInProgress(a: InProgress | null, b: InProgress | null, readings: ReadingRecord[]): InProgress | null {
  const newer = !a ? b : !b ? a : a.updatedAt >= b.updatedAt ? a : b;
  if (!newer) return null;
  // Finished on some device after this place was saved: nothing to continue.
  const finishedSince = readings.some((r) => r.passageId === newer.passageId && r.completedAt >= newer.updatedAt);
  return finishedSince ? null : newer;
}

const changedAt = (w: SavedWord) => w.updatedAt ?? w.savedAt;

export function mergeWords(a: WordList, b: WordList): WordList {
  const words = new Map<string, SavedWord>();
  for (const w of [...a.words, ...b.words]) {
    const key = termKey(w.term);
    const seen = words.get(key);
    if (!seen || changedAt(w) > changedAt(seen) || (changedAt(w) === changedAt(seen) && w.reviews > seen.reviews)) {
      words.set(key, w);
    }
  }

  const removed = new Map<string, RemovedWord>();
  for (const r of [...(a.removed ?? []), ...(b.removed ?? [])]) {
    const key = termKey(r.term);
    const seen = removed.get(key);
    if (!seen || r.at > seen.at) removed.set(key, { term: key, at: r.at });
  }

  // Whichever happened last wins: the removal, or the word's last save or review.
  for (const [key, r] of removed) {
    const w = words.get(key);
    if (!w) continue;
    if (r.at > changedAt(w)) words.delete(key);
    else removed.delete(key);
  }

  const keptRemoved = [...removed.values()].sort((x, y) => x.at.localeCompare(y.at)).slice(-MAX_REMOVED);
  return {
    v: 1,
    words: [...words.values()].sort((x, y) => x.savedAt.localeCompare(y.savedAt)),
    ...(keptRemoved.length ? { removed: keptRemoved } : {}),
  };
}

/** What a signed-in browser and the server exchange. */
export type SyncedData = { history: History; words: WordList };

export function mergeData(a: SyncedData, b: SyncedData): SyncedData {
  return { history: mergeHistory(a.history, b.history), words: mergeWords(a.words, b.words) };
}

/** Checks data from the other side (the server checks what browsers send). */
export function parseData(raw: unknown): SyncedData | null {
  const r = raw as Partial<SyncedData> | null;
  const history = History.safeParse(r?.history);
  const words = WordList.safeParse(r?.words);
  return history.success && words.success ? { history: history.data, words: words.data } : null;
}
