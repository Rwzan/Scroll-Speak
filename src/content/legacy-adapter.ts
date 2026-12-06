/**
 * One-time bridge from the legacy app (legacy/index.html) to typed content.
 * Used by scripts/migrate-legacy.ts and tests/unit/legacy-migration.test.ts.
 * Delete this file, the script and that test when legacy/ is retired.
 *
 * Only type imports here, so Node can run the script with type stripping.
 */
import type { Passage } from "../lib/schemas/passage";
import type { Topic } from "../lib/schemas/topic";

export type LegacyItem = { h: string; p: string; v: [term: string, definition: string, arabic: string][] };
export type LegacySub = { name: string; items: LegacyItem[] };
export type LegacyTopic = { id: string; name: string; c: string; subs: LegacySub[] };
export type LegacyIcons = Record<string, string>;

/** "Stars & galaxies" → "stars-and-galaxies", "The world's oldest…" → "the-worlds-oldest" */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Pulls `const <name>=` … `<end>` out of the legacy script and evaluates it. */
function extractLiteral(html: string, name: string, end: string): unknown {
  const marker = `const ${name}=`;
  const start = html.indexOf(marker);
  if (start === -1) throw new Error(`legacy: ${marker} not found`);
  const stop = html.indexOf(end, start);
  if (stop === -1) throw new Error(`legacy: end of ${name} not found`);
  const source = html.slice(start + marker.length, stop + end.trimEnd().length);
  // Trusted input: our own file in this repo, not user data.
  return new Function(`return (${source.replace(/;\s*$/, "")});`)();
}

export function extractLegacy(html: string): { data: LegacyTopic[]; icons: LegacyIcons } {
  const icons = extractLiteral(html, "IC", "};") as LegacyIcons;
  const data = extractLiteral(html, "DATA", "\n];") as LegacyTopic[];
  return { data, icons };
}

export function adaptLegacy(data: LegacyTopic[]): { topics: Topic[]; passages: Passage[] } {
  const topics: Topic[] = [];
  const passages: Passage[] = [];

  for (const t of data) {
    const subtopics = t.subs.map((s) => ({ id: slugify(s.name), name: s.name }));
    topics.push({ id: t.id, name: t.name, color: t.c, subtopics });

    t.subs.forEach((s, i) => {
      for (const item of s.items) {
        passages.push({
          id: slugify(item.h),
          title: item.h,
          topicId: t.id,
          subtopicId: subtopics[i].id,
          paragraphs: [item.p],
          vocabulary: item.v.map(([term, definition, arabic]) => ({ term, definition, arabic })),
          source: "curated",
        });
      }
    });
  }

  return { topics, passages };
}
