import { z } from "zod";

/**
 * One Passage shape for everything the reader shows: curated passages from
 * src/content/library.ts and AI-generated ones from /api/passages/generate.
 * See ARCHITECTURE.md §2.2.
 *
 * Fields the curated library does not have yet (subject, partOfSpeech,
 * comprehensionQuestion) are optional here. GeneratedPassage below makes
 * them required for model output.
 */

export const PartOfSpeech = z.enum(["noun", "verb", "adjective", "adverb", "phrase", "other"]);

export const VocabEntry = z.object({
  term: z.string().min(1).describe("Word or short phrase exactly as it appears in the passage"),
  definition: z.string().min(1).describe("Simple English definition for a learner"),
  arabic: z.string().min(1).describe("Arabic translation (Modern Standard Arabic, meaning in context)"),
  partOfSpeech: PartOfSpeech.optional(),
  example: z.string().min(1).optional().describe("Short example sentence that is not from the passage"),
});

export const ComprehensionQuestion = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(1).describe("Why the answer is correct, citing the passage"),
});

export const PassageSource = z.enum(["curated", "ai"]);

export const Passage = z.object({
  /** Slug for curated passages, UUID for generated ones. */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "id must be a lowercase slug or UUID"),
  title: z.string().min(1).max(90),
  subject: z.string().min(1).optional(),
  /** Links to src/content/topics.ts. */
  topicId: z.string().min(1),
  /** Curated passages only: the subtopic they belong to. */
  subtopicId: z.string().min(1).optional(),
  paragraphs: z.array(z.string().min(1)).min(1).max(3),
  vocabulary: z.array(VocabEntry).min(3).max(5),
  comprehensionQuestion: ComprehensionQuestion.optional(),
  source: PassageSource,
});

/** What the model fills in. The server adds id, source and topicId. */
export const GeneratedPassage = z.object({
  title: Passage.shape.title,
  subject: z.string().min(1).describe("Cultural subject, e.g. 'Tea ceremonies in Japan'"),
  paragraphs: Passage.shape.paragraphs,
  vocabulary: z.array(VocabEntry.extend({ partOfSpeech: PartOfSpeech })).min(3).max(5),
  comprehensionQuestion: ComprehensionQuestion,
});

export const PassageLength = z.enum(["short", "standard", "long"]);

export const GenerateRequest = z.object({
  topicId: z.string().min(1),
  /** Free-text cultural angle. Optional. */
  subject: z.string().trim().max(120).optional(),
  /** e.g. "West Africa", "Levant". Optional. */
  region: z.string().trim().max(60).optional(),
  length: PassageLength.default("standard"),
});

export type PartOfSpeech = z.infer<typeof PartOfSpeech>;
export type VocabEntry = z.infer<typeof VocabEntry>;
export type ComprehensionQuestion = z.infer<typeof ComprehensionQuestion>;
export type PassageSource = z.infer<typeof PassageSource>;
export type Passage = z.infer<typeof Passage>;
export type GeneratedPassage = z.infer<typeof GeneratedPassage>;
export type PassageLength = z.infer<typeof PassageLength>;
export type GenerateRequest = z.infer<typeof GenerateRequest>;
