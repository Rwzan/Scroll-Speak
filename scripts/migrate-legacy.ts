/**
 * One-time migration: legacy/index.html → typed content in src/content/.
 *
 *   node scripts/migrate-legacy.ts
 *
 * Writes topics.ts, library.ts and topic-icons.tsx. After the migration those
 * files are the source of truth and are edited by hand; re-running this
 * script overwrites them. Delete it together with legacy/ (see legacy-adapter.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { adaptLegacy, extractLegacy } from "../src/content/legacy-adapter.ts";

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("legacy/index.html", root), "utf8");
const { data, icons } = extractLegacy(html);
const { topics, passages } = adaptLegacy(data);

const HEADER = `// Migrated from legacy/index.html by scripts/migrate-legacy.ts.
// This file is now the source of truth: edit it directly.
`;

/** JSON → TS object literal: unquoted identifier keys, 2-space indent. */
const toTs = (value: unknown) => JSON.stringify(value, null, 2).replace(/^(\s*)"([A-Za-z_]\w*)":/gm, "$1$2:");

const topicIds = topics.map((t) => t.id);

writeFileSync(
  new URL("src/content/topics.ts", root),
  `${HEADER}import type { Topic } from "@/lib/schemas/topic";

export const TOPIC_IDS = ${JSON.stringify(topicIds)} as const;
export type TopicId = (typeof TOPIC_IDS)[number];

export const topics: (Topic & { id: TopicId })[] = ${toTs(topics)};
`,
);

writeFileSync(
  new URL("src/content/library.ts", root),
  `${HEADER}import type { Passage } from "@/lib/schemas/passage";

/** The curated passages, in the original reading order. */
export const library: Passage[] = ${toTs(passages)};
`,
);

// Inner SVG markup from the legacy IC map is valid JSX as-is
// (only lowercase attributes such as cx, rx, transform, d).
const iconEntries = topicIds
  .map((id) => {
    const markup = icons[id];
    if (!markup) throw new Error(`legacy: no icon for topic "${id}"`);
    return `  ${id}: (\n    <>\n      ${markup.replace(/\/>(?=<)/g, "/>\n      ")}\n    </>\n  ),`;
  })
  .join("\n");

writeFileSync(
  new URL("src/content/topic-icons.tsx", root),
  `${HEADER}import type { ReactElement } from "react";
import type { TopicId } from "./topics";

/**
 * Inner shapes of each topic icon (24×24 viewBox, stroke-only). The caller
 * wraps them in <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
 * so the icon takes the topic colour from CSS.
 */
export const topicIconShapes: Record<TopicId, ReactElement> = {
${iconEntries}
};
`,
);

console.log(`Migrated ${topics.length} topics and ${passages.length} passages.`);
