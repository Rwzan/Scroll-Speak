import type { GeneratedPassage, PassageLength } from "@/lib/schemas/passage";
import { countWords, LENGTHS, wordRange } from "./lengths";

/**
 * Checks a model response that already matches the schema but might still be
 * unusable in the reader (ARCHITECTURE.md §2.5). Returns the problems in plain
 * English: the route retries once and tells the model what to fix.
 */
export function validatePassage(passage: GeneratedPassage, length: PassageLength): string[] {
  const problems: string[] = [];
  const target = LENGTHS[length];
  const text = passage.paragraphs.join(" ");

  const words = countWords(text);
  const range = wordRange(length);
  if (words < range.min || words > range.max) {
    problems.push(`The passage has ${words} words; it must have between ${range.min} and ${range.max}.`);
  }

  if (passage.paragraphs.length !== target.paragraphs) {
    problems.push(`Write exactly ${target.paragraphs} paragraph(s), not ${passage.paragraphs.length}.`);
  }
  passage.paragraphs.forEach((p, i) => {
    if (countWords(p) < 15) problems.push(`Paragraph ${i + 1} is a fragment (under 15 words).`);
  });

  const { min, max } = target.vocabulary;
  if (passage.vocabulary.length < min || passage.vocabulary.length > max) {
    problems.push(
      min === max
        ? `Give exactly ${min} vocabulary items, not ${passage.vocabulary.length}.`
        : `Give ${min} to ${max} vocabulary items, not ${passage.vocabulary.length}.`,
    );
  }
  const seen = new Set<string>();
  for (const v of passage.vocabulary) {
    const term = v.term.trim().toLowerCase();
    if (seen.has(term)) problems.push(`The vocabulary item "${v.term}" is listed twice.`);
    seen.add(term);
    if (!appearsIn(v.term, text)) {
      problems.push(`The vocabulary term "${v.term}" does not appear word for word in the passage.`);
    }
    if (!/[؀-ۿ]/.test(v.arabic)) {
      problems.push(`The Arabic for "${v.term}" is not written in Arabic script.`);
    }
  }

  for (const [where, value] of strings(passage)) {
    if (/[<>#*`_\[\]{}]/.test(value)) {
      problems.push(`The ${where} contains markup characters (< > # * \` _ [ ] { }); use plain text only.`);
    }
  }

  const { options, answerIndex } = passage.comprehensionQuestion;
  const distinct = new Set(options.map((o) => o.trim().toLowerCase()));
  if (distinct.size !== options.length) problems.push("The question's four options must all be different.");
  if (!options[answerIndex]) problems.push("The question's answerIndex does not point to an option.");

  return problems;
}

/** Case-insensitive, whole-word match: "trap" does not match "traps". */
export function appearsIn(term: string, text: string): boolean {
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

function* strings(p: GeneratedPassage): Generator<[string, string]> {
  yield ["title", p.title];
  yield ["subject", p.subject];
  for (const [i, para] of p.paragraphs.entries()) yield [`paragraph ${i + 1}`, para];
  for (const v of p.vocabulary) {
    yield [`vocabulary item "${v.term}"`, `${v.term} ${v.definition} ${v.example ?? ""}`];
  }
  const q = p.comprehensionQuestion;
  yield ["question", [q.question, ...q.options, q.explanation].join(" ")];
}
