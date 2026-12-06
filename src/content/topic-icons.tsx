// Migrated from legacy/index.html by scripts/migrate-legacy.ts.
// This file is now the source of truth: edit it directly.
import type { ReactElement } from "react";
import type { TopicId } from "./topics";

/**
 * Inner shapes of each topic icon (24×24 viewBox, stroke-only). The caller
 * wraps them in <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
 * so the icon takes the topic colour from CSS.
 */
export const topicIconShapes: Record<TopicId, ReactElement> = {
  space: (
    <>
      <circle cx="12" cy="12" r="5"/>
      <ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-20 12 12)"/>
    </>
  ),
  body: (
    <>
      <path d="M2 12h4l2.5-6 3.5 12 2.5-6H22"/>
    </>
  ),
  history: (
    <>
      <path d="M3 9l9-5 9 5zM4 20h16M6 20V10M10 20V10M14 20V10M18 20V10"/>
    </>
  ),
  mind: (
    <>
      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>
    </>
  ),
  nature: (
    <>
      <path d="M2 14c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 4-2 5-1.2M2 19c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 4-2 5-1.2"/>
      <circle cx="16" cy="6" r="2.5"/>
    </>
  ),
  money: (
    <>
      <path d="M3 20h18M6 20v-6M11 20V8M16 20v-9M20 4l-6 5-4-3-6 5"/>
    </>
  ),
  lang: (
    <>
      <path d="M4 5h16v11H10l-5 4v-4H4z"/>
      <path d="M8 10h8"/>
    </>
  ),
  tech: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2"/>
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>
    </>
  ),
};
