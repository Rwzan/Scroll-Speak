import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Passage } from "@/lib/schemas/passage";

/**
 * The shared library (ARCHITECTURE.md §4.3, ADR-28): every generated passage
 * is stored and shown to every reader in its topic. `data` is the whole
 * Passage, checked with the same Zod schema when written and read; only the
 * columns we filter or sort on are copied out of it.
 * Phase 7 (accounts) adds the Auth.js tables and passages.ownerId.
 */
export const passages = pgTable(
  "passages",
  {
    id: uuid("id").primaryKey(),
    topicId: text("topic_id").notNull(),
    title: text("title").notNull(),
    data: jsonb("data").$type<Passage>().notNull(),
    /** Hashed visitor cookie of whoever generated it (abuse checks), never shown. */
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Reports from different visitors; at REPORT_HIDE_AT the passage is hidden for everyone. */
    reportCount: integer("report_count").notNull().default(0),
    hidden: boolean("hidden").notNull().default(false),
  },
  (t) => [index("passages_visible_topic_idx").on(t.topicId, t.createdAt).where(sql`${t.hidden} = false`)],
);

/** One report per visitor per passage, so one person can't hide a passage alone. */
export const reports = pgTable(
  "reports",
  {
    passageId: uuid("passage_id")
      .notNull()
      .references(() => passages.id, { onDelete: "cascade" }),
    /** Hashed visitor cookie. */
    reporter: text("reporter").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.passageId, t.reporter] })],
);
