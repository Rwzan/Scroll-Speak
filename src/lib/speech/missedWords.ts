import { speakableWord, type Token } from "@/lib/teleprompter/tokenize";

/** Function words and very common words: not worth practising on their own. */
const SKIP = new Set(
  "a an and are as at be but by for from had has have he her his in is it its of on or our she so than that the their them then there they this to was we were which who with you your about after again also around because been before being could did does each even every into just like many more most much must not now only other over same some such very what when where while will would".split(
    " ",
  ),
);

/**
 * Words of the passage that "Check me" did not hear, to practise on the end
 * screen: in reading order, each word once, without function words or numbers,
 * and a handful at most (a long list reads as a verdict, not as practice).
 */
export function missedWords(tokens: readonly Token[], said: ReadonlySet<number>, max = 8): string[] {
  const seen = new Set<string>();
  const missed: string[] = [];
  for (const t of tokens) {
    if (said.has(t.index) || !t.normalized || t.normalized.length < 3 || SKIP.has(t.normalized) || /\d/.test(t.normalized)) continue;
    if (seen.has(t.normalized)) continue;
    seen.add(t.normalized);
    missed.push(speakableWord(t.text));
    if (missed.length === max) break;
  }
  return missed;
}
