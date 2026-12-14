import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { History } from "@/lib/progress";
import type { Passage } from "@/lib/schemas/passage";
import type { WordList } from "@/lib/words";

// ── Accounts (Better Auth core schema, ADR-29) ───────────────────────────────
// Column names follow Better Auth's model fields; the Drizzle adapter maps them.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * A signed-in reader's history and word list, synced across devices (ADR-30).
 * The same Zod-checked documents the browser keeps; merged, never overwritten.
 */
export const userData = pgTable("user_data", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  history: jsonb("history").$type<History>().notNull(),
  words: jsonb("words").$type<WordList>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── The shared library (ADR-28) ──────────────────────────────────────────────

/**
 * The shared library (ARCHITECTURE.md §4.3, ADR-28): every generated passage
 * is stored and shown to every reader in its topic. `data` is the whole
 * Passage, checked with the same Zod schema when written and read; only the
 * columns we filter or sort on are copied out of it.
 */
export const passages = pgTable(
  "passages",
  {
    id: uuid("id").primaryKey(),
    topicId: text("topic_id").notNull(),
    title: text("title").notNull(),
    data: jsonb("data").$type<Passage>().notNull(),
    /** The signed-in reader who generated it. Kept readable when the account is deleted (§4.3). */
    ownerId: text("owner_id").references(() => user.id, { onDelete: "set null" }),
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
