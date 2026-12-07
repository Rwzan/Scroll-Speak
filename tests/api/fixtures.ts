import { MockLanguageModelV4 } from "ai/test";
import type { GeneratedPassage } from "@/lib/schemas/passage";

/** A passage that passes every check for length "standard" (80 words, 3 vocabulary items). */
export function goodPassage(): GeneratedPassage {
  return {
    title: "Picnics under the blossoms",
    subject: "Hanami, cherry blossom viewing in Japan",
    paragraphs: [
      "In Japan, people gather each spring to admire the cherry blossoms in a custom called hanami. Families and friends spread blankets beneath the trees in parks and share picnics while the pale pink flowers drift down around them. The blossoms last only about a week, so weather reports announce when they will bloom in each city. Many people say the short life of the flowers is a gentle reminder to enjoy each moment, because beautiful things rarely stay for long.",
    ],
    vocabulary: [
      { term: "admire", definition: "to look at something and enjoy it", arabic: "يُعجَب بـ", partOfSpeech: "verb", example: "We stopped to admire the view." },
      { term: "drift", definition: "to move slowly through the air or water", arabic: "يتهادى", partOfSpeech: "verb", example: "Clouds drift across the sky." },
      { term: "reminder", definition: "something that makes you remember", arabic: "تذكير", partOfSpeech: "noun", example: "The note was a reminder to call home." },
    ],
    comprehensionQuestion: {
      question: "Why do weather reports announce when the blossoms will bloom?",
      options: [
        "Because the blossoms last only about a week",
        "Because picnics are not allowed in winter",
        "Because the trees grow only in one city",
        "Because the flowers change colour every day",
      ],
      answerIndex: 0,
      explanation: "The passage says the blossoms last only about a week, so people need to know when to go.",
    },
  };
}

export type Scripted = GeneratedPassage | string | Error;

/** A mock Gemini: each call returns the next scripted response (an object as JSON, raw text, or a thrown error). */
export function scriptedModel(...responses: Scripted[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const next = responses[Math.min(call++, responses.length - 1)];
      if (next instanceof Error) throw next;
      const text = typeof next === "string" ? next : JSON.stringify(next);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 20, text: 20, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
}

/** The prompt text the model received on its nth call. */
export function promptOf(model: MockLanguageModelV4, n: number): string {
  return JSON.stringify(model.doGenerateCalls[n].prompt);
}
