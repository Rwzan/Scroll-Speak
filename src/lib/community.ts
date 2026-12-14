import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { passages, reports } from "@/db/schema";
import { Passage } from "@/lib/schemas/passage";

/**
 * The shared library (ADR-28): every generated passage is stored and offered
 * to every reader in its topic, labelled "AI-generated · from readers".
 * A report from REPORT_HIDE_AT different networks hides it for everyone.
 */

export const REPORT_HIDE_AT = 3;
/** The newest passages the library lists (metadata only). */
export const LIST_LIMIT = 500;

export const REPORT_REASONS = ["facts", "inappropriate", "language", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** What the library needs to list and pick a passage; the text loads with the passage. */
export type SharedPassageSummary = {
  id: string;
  topicId: string;
  title: string;
  subject?: string;
  createdAt: string;
};

export async function sharePassage(
  db: Db,
  passage: Passage,
  createdBy: string | null,
  ownerId: string | null = null,
): Promise<void> {
  const data = Passage.parse(passage);
  await db
    .insert(passages)
    .values({ id: data.id, topicId: data.topicId, title: data.title, data, createdBy, ownerId })
    .onConflictDoNothing();
}

/** A visible shared passage, checked with the Passage schema, or null. */
export async function getSharedPassage(db: Db, id: string): Promise<Passage | null> {
  const [row] = await db
    .select({ data: passages.data })
    .from(passages)
    .where(and(eq(passages.id, id), eq(passages.hidden, false)))
    .limit(1);
  const parsed = Passage.safeParse(row?.data);
  return parsed.success ? parsed.data : null;
}

export async function listSharedPassages(db: Db, limit = LIST_LIMIT): Promise<SharedPassageSummary[]> {
  const rows = await db
    .select({
      id: passages.id,
      topicId: passages.topicId,
      title: passages.title,
      subject: sql<string | null>`${passages.data}->>'subject'`,
      createdAt: passages.createdAt,
    })
    .from(passages)
    .where(eq(passages.hidden, false))
    .orderBy(desc(passages.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    topicId: r.topicId,
    title: r.title,
    ...(r.subject ? { subject: r.subject } : {}),
    createdAt: new Date(r.createdAt).toISOString(),
  }));
}

export type ReportResult = { found: boolean; counted: boolean; hidden: boolean };

/**
 * Records one report per reporter (a hashed network address) per passage.
 * The passage is hidden for everyone at REPORT_HIDE_AT reports.
 */
export async function reportPassage(db: Db, id: string, reporter: string, reason: ReportReason): Promise<ReportResult> {
  const [exists] = await db.select({ hidden: passages.hidden }).from(passages).where(eq(passages.id, id)).limit(1);
  if (!exists) return { found: false, counted: false, hidden: false };

  const inserted = await db
    .insert(reports)
    .values({ passageId: id, reporter, reason })
    .onConflictDoNothing()
    .returning({ passageId: reports.passageId });
  if (inserted.length === 0) return { found: true, counted: false, hidden: exists.hidden };

  const [updated] = await db
    .update(passages)
    .set({
      reportCount: sql`${passages.reportCount} + 1`,
      hidden: sql`${passages.hidden} or ${passages.reportCount} + 1 >= ${REPORT_HIDE_AT}`,
    })
    .where(eq(passages.id, id))
    .returning({ hidden: passages.hidden });
  return { found: true, counted: true, hidden: updated?.hidden ?? exists.hidden };
}
