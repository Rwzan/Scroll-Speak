export type Subtopic = {
  id: string;
  name: string;
};

export type Topic = {
  id: string;
  name: string;
  /** Accent colour used by the topic card and the reading stage (CSS colour). */
  color: string;
  subtopics: Subtopic[];
};
