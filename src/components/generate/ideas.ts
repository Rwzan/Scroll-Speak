import type { TopicId } from "@/content";

/**
 * Ready ideas for "What about?", per topic: tapping one fills the field. For
 * learners the hardest step is having an idea in English; these show what a
 * good one looks like. Each is short and fits the 120-character limit.
 */
export const IDEAS: Record<TopicId, readonly string[]> = {
  space: ["Stars that guided desert travellers", "The first Arab astronomers", "Why the Moon changes shape"],
  body: ["What happens when we fast", "Why we yawn", "How the heart keeps time"],
  history: ["The House of Wisdom in Baghdad", "The Silk Road markets", "Paper reaching the Arab world"],
  mind: ["Why habits are hard to break", "How we remember faces", "Why we enjoy stories"],
  nature: ["Camels in the desert", "Date palms and their farmers", "Birds that migrate over the Gulf"],
  money: ["Markets and bargaining", "The first coins", "How a small shop grows"],
  lang: ["English words that came from Arabic", "Coffee houses in Damascus", "Wedding traditions around the world"],
  tech: ["How maps on phones know where you are", "Who invented the camera", "How translation apps work"],
};
