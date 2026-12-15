import type { TopicId } from "./topics";

export type ChapterArt = {
  src: string;
  /** CSS object-position to keep the focal point balanced in card vignettes. */
  position?: string;
};

/**
 * Curated bookplate illustrations for the eight library chapters.
 * Stored in public/images/chapters/ and tuned with theme-adaptive blend modes.
 */
export const CHAPTER_ART: Record<TopicId, ChapterArt> = {
  space: { src: "/images/chapters/space.jpg", position: "center center" },
  body: { src: "/images/chapters/body.jpg", position: "center center" },
  history: { src: "/images/chapters/history.jpg", position: "center center" },
  mind: { src: "/images/chapters/mind.jpg", position: "center center" },
  nature: { src: "/images/chapters/nature.jpg", position: "center center" },
  money: { src: "/images/chapters/money.jpg", position: "center center" },
  lang: { src: "/images/chapters/lang.jpg", position: "center center" },
  tech: { src: "/images/chapters/tech.jpg", position: "center center" },
};

/** Botanical and filigree framing ornaments in public/images/ornaments/. */
export const ORNAMENT_ART = {
  vineBorder: "/images/ornaments/vine-border.jpg",
  rosetteMedallion: "/images/ornaments/rosette-medallion.jpg",
  dividerFlourish: "/images/ornaments/divider-flourish.jpg",
  scrollCrest: "/images/ornaments/scroll-crest.jpg",
} as const;
