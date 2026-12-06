// Migrated from legacy/index.html by scripts/migrate-legacy.ts.
// This file is now the source of truth: edit it directly.
import type { Topic } from "@/lib/schemas/topic";

export const TOPIC_IDS = ["space","body","history","mind","nature","money","lang","tech"] as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const topics: (Topic & { id: TopicId })[] = [
  {
    id: "space",
    name: "Space",
    color: "#34406e",
    subtopics: [
      {
        id: "planets",
        name: "Planets"
      },
      {
        id: "stars-and-galaxies",
        name: "Stars & galaxies"
      }
    ]
  },
  {
    id: "body",
    name: "Human Body",
    color: "#8f3328",
    subtopics: [
      {
        id: "the-brain",
        name: "The brain"
      },
      {
        id: "body-facts",
        name: "Body facts"
      }
    ]
  },
  {
    id: "history",
    name: "History",
    color: "#9a6a2a",
    subtopics: [
      {
        id: "ancient-world",
        name: "Ancient world"
      },
      {
        id: "inventions",
        name: "Inventions"
      }
    ]
  },
  {
    id: "mind",
    name: "Psychology",
    color: "#5e3d6e",
    subtopics: [
      {
        id: "habits-and-mind",
        name: "Habits & mind"
      },
      {
        id: "people-and-society",
        name: "People & society"
      }
    ]
  },
  {
    id: "nature",
    name: "Nature & Animals",
    color: "#3f6b4a",
    subtopics: [
      {
        id: "ocean",
        name: "Ocean"
      },
      {
        id: "animals",
        name: "Animals"
      }
    ]
  },
  {
    id: "money",
    name: "Business & Money",
    color: "#a07a1f",
    subtopics: [
      {
        id: "famous-companies",
        name: "Famous companies"
      },
      {
        id: "money-and-economics",
        name: "Money & economics"
      }
    ]
  },
  {
    id: "lang",
    name: "Language & Culture",
    color: "#7a1f3d",
    subtopics: [
      {
        id: "words",
        name: "Words"
      },
      {
        id: "food-and-traditions",
        name: "Food & traditions"
      }
    ]
  },
  {
    id: "tech",
    name: "Technology",
    color: "#2f5d6b",
    subtopics: [
      {
        id: "the-internet",
        name: "The internet"
      },
      {
        id: "computers-and-ai",
        name: "Computers & AI"
      }
    ]
  }
];
