/**
 * Guards the port from legacy/index.html: every original passage, word and
 * translation must survive unchanged. If you edit a curated passage on
 * purpose, update or delete this test. Delete it with legacy/ and the
 * migration script once the old app is retired.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { topics } from "@/content";
// The raw migrated data (content/index.ts adds the Phase 6 questions on top).
import { library } from "@/content/library";
import { adaptLegacy, extractLegacy, slugify } from "@/content/legacy-adapter";

const html = readFileSync(new URL("../../legacy/index.html", import.meta.url), "utf8");
const legacy = extractLegacy(html);

describe("legacy migration", () => {
  it("reads 8 topics, 32 passages and 8 icons from the legacy file", () => {
    expect(legacy.data).toHaveLength(8);
    expect(legacy.data.flatMap((t) => t.subs.flatMap((s) => s.items))).toHaveLength(32);
    expect(Object.keys(legacy.icons)).toHaveLength(8);
  });

  it("matches the migrated content exactly", () => {
    const adapted = adaptLegacy(legacy.data);
    expect(library).toEqual(adapted.passages);
    expect(topics).toEqual(adapted.topics);
  });
});

describe("slugify", () => {
  it.each([
    ["Stars & galaxies", "stars-and-galaxies"],
    ["Why unfinished tasks bother you", "why-unfinished-tasks-bother-you"],
    ["The world’s oldest company", "the-worlds-oldest-company"],
    ["  Money & economics!  ", "money-and-economics"],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});
