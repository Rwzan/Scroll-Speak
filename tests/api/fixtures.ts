import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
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

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

/**
 * A mock Gemini: each call returns the next scripted response (an object as
 * JSON, raw text, or a thrown error), whole or streamed in small pieces.
 */
export function scriptedModel(...responses: Scripted[]) {
  let call = 0;
  const next = () => {
    const response = responses[Math.min(call++, responses.length - 1)];
    if (response instanceof Error) throw response;
    return typeof response === "string" ? response : JSON.stringify(response);
  };
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: next() }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
    doStream: async () => {
      const text = next();
      const pieces = text.match(/[\s\S]{1,12}/g) ?? [];
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start" as const, id: "t" },
            ...pieces.map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
            { type: "text-end" as const, id: "t" },
            { type: "finish" as const, finishReason: { unified: "stop" as const, raw: undefined }, usage: USAGE },
          ],
        }),
      };
    },
  });
}

/** The prompt text the model received on its nth call. */
export function promptOf(model: MockLanguageModelV4, n: number): string {
  return JSON.stringify(model.doGenerateCalls[n].prompt);
}
