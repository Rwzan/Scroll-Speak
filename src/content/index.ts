import type { Passage } from "@/lib/schemas/passage";
import { library as migrated } from "./library";
import { questions } from "./questions";
import { topics, type TopicId } from "./topics";

export { TOPIC_IDS, topics, type TopicId } from "./topics";
export { topicIconShapes } from "./topic-icons";
export { CHAPTER_ART, ORNAMENT_ART } from "./topic-art";

/** The curated passages, each with its comprehension question (content/questions.ts). */
export const library: Passage[] = migrated.map((p) => ({ ...p, comprehensionQuestion: questions[p.id] }));

const byId = new Map(library.map((p) => [p.id, p]));

export function getPassage(id: string): Passage | undefined {
  return byId.get(id);
}

export function getTopic(id: string) {
  return topics.find((t) => t.id === id);
}

export function isTopicId(id: string): id is TopicId {
  return topics.some((t) => t.id === id);
}

/** Curated passages for a topic, optionally narrowed to one subtopic, in library order. */
export function getPassages(topicId: string, subtopicId?: string): Passage[] {
  return library.filter((p) => p.topicId === topicId && (!subtopicId || p.subtopicId === subtopicId));
}
