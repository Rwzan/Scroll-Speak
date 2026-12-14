import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import * as schema from "@/db/schema";
import { createGenerateHandler, createLibraryHandler, createReportHandler } from "@/lib/api/passages";
import { getSharedPassage, listSharedPassages, REPORT_HIDE_AT, reportPassage, sharePassage } from "@/lib/community";
import { createQuota, MemoryStore } from "@/lib/quota";
import { Passage } from "@/lib/schemas/passage";
import { goodPassage, scriptedModel } from "./fixtures";

/** The shared library (ADR-28) against a real Postgres in memory (PGlite), with the real migrations. */

let db: Db;

// One database per file (starting PGlite takes seconds); emptied before each test.
beforeAll(async () => {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  db = pg as unknown as Db;
}, 60_000);

beforeEach(async () => {
  await db.execute(sql`truncate ${schema.reports}, ${schema.passages}`);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const passage = (over: Partial<Passage> = {}): Passage =>
  Passage.parse({ ...goodPassage(), id: uuid(), topicId: "nature", source: "ai", ...over });

const req = (body: unknown, ip = "203.0.113.7") =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

describe("storing and reading shared passages", () => {
  it("a stored passage reads back whole and validated", async () => {
    const p = passage();
    await sharePassage(db, p, "visitor-hash");
    expect(await getSharedPassage(db, p.id)).toEqual(p);
    expect(await getSharedPassage(db, uuid())).toBeNull();
  });

  it("storing the same passage twice is harmless", async () => {
    const p = passage();
    await sharePassage(db, p, null);
    await sharePassage(db, p, null);
    expect(await listSharedPassages(db)).toHaveLength(1);
  });

  it("lists newest first, with what the library shows", async () => {
    const older = passage({ title: "Older" });
    await sharePassage(db, older, null);
    await new Promise((r) => setTimeout(r, 5));
    const newer = passage({ title: "Newer", topicId: "space" });
    await sharePassage(db, newer, null);
    const list = await listSharedPassages(db);
    expect(list.map((p) => p.title)).toEqual(["Newer", "Older"]);
    expect(list[0]).toEqual({
      id: newer.id,
      topicId: "space",
      title: "Newer",
      subject: newer.subject,
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    });
  });
});

describe("reports", () => {
  it(`hides a passage for everyone after ${REPORT_HIDE_AT} reports from different networks`, async () => {
    const p = passage();
    await sharePassage(db, p, null);
    for (let i = 1; i < REPORT_HIDE_AT; i++) {
      expect(await reportPassage(db, p.id, `net-${i}`, "facts")).toEqual({ found: true, counted: true, hidden: false });
    }
    expect(await getSharedPassage(db, p.id)).not.toBeNull();
    expect(await reportPassage(db, p.id, "net-last", "inappropriate")).toEqual({ found: true, counted: true, hidden: true });
    expect(await getSharedPassage(db, p.id)).toBeNull();
    expect(await listSharedPassages(db)).toEqual([]);
  });

  it("one network can't hide a passage alone: its repeat reports don't count", async () => {
    const p = passage();
    await sharePassage(db, p, null);
    for (let i = 0; i < 5; i++) await reportPassage(db, p.id, "same-net", "facts");
    const [row] = await db.select().from(schema.passages);
    expect(row.reportCount).toBe(1);
    expect(row.hidden).toBe(false);
  });

  it("an unknown passage is not found", async () => {
    expect(await reportPassage(db, uuid(), "net", "other")).toEqual({ found: false, counted: false, hidden: false });
  });
});

describe("the API", () => {
  const quota = () =>
    createQuota(new MemoryStore(), { limit: 10, ipLimit: 30, timeZone: "Asia/Riyadh", salt: "t", now: () => new Date(), secureCookie: true });

  it("a generated passage goes into the shared library", async () => {
    const POST = createGenerateHandler({ models: () => [scriptedModel(goodPassage())], quota, db: () => db });
    const res = await POST(req({ topicId: "nature" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-shared")).toBe("1");
    const { id } = await res.json();
    expect((await getSharedPassage(db, id))?.title).toBe(goodPassage().title);

    const list = await (await createLibraryHandler({ db: () => db })()).json();
    expect(list.passages.map((p: { id: string }) => p.id)).toEqual([id]);
  });

  it("if the database fails, the reader still gets the passage", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { insert: () => { throw new Error("db down"); } } as unknown as Db;
    const POST = createGenerateHandler({ models: () => [scriptedModel(goodPassage())], quota, db: () => broken });
    const res = await POST(req({ topicId: "nature" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-shared")).toBeNull();
  });

  it("without a database the library is empty and nothing breaks", async () => {
    const res = await createLibraryHandler({ db: () => null })();
    expect(await res.json()).toEqual({ passages: [] });
  });

  it("report: validates the reason, counts one per network, 404 for unknown ids", async () => {
    const p = passage();
    await sharePassage(db, p, null);
    const report = createReportHandler({ db: () => db });

    expect((await report(req({ reason: "boring" }), p.id)).status).toBe(400);
    expect((await report(req({ reason: "facts" }), "not-a-uuid")).status).toBe(404);
    expect((await report(req({ reason: "facts" }), uuid())).status).toBe(404);

    expect(await (await report(req({ reason: "facts" }, "1.1.1.1"), p.id)).json()).toEqual({ counted: true, hidden: false });
    expect(await (await report(req({ reason: "facts" }, "1.1.1.1"), p.id)).json()).toEqual({ counted: false, hidden: false });
    await report(req({ reason: "facts" }, "2.2.2.2"), p.id);
    expect(await (await report(req({ reason: "other" }, "3.3.3.3"), p.id)).json()).toEqual({ counted: true, hidden: true });
  });
});
