import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import * as schema from "@/db/schema";
import { createDataHandlers, createDeleteHandler, createMeHandler } from "@/lib/api/me";
import { createGenerateHandler, createQuotaHandler } from "@/lib/api/passages";
import type { SignedInUser } from "@/lib/auth";
import { sharePassage } from "@/lib/community";
import { EMPTY_HISTORY, recordCompletion, recordQuiz } from "@/lib/progress";
import { createQuota, MemoryStore } from "@/lib/quota";
import { Passage } from "@/lib/schemas/passage";
import { EMPTY_WORDS, removeWord, saveWord } from "@/lib/words";
import { goodPassage, scriptedModel } from "./fixtures";

/** Accounts (ADR-29) and syncing (ADR-30) against a real Postgres in memory. */

let db: Db;
const ALICE: SignedInUser = { id: "user-alice", name: "Alice", email: "alice@example.com", image: null };
const BOB: SignedInUser = { id: "user-bob", name: "Bob", email: "bob@example.com", image: null };

beforeAll(async () => {
  const pg = drizzle({ client: new PGlite(), schema });
  await migrate(pg, { migrationsFolder: "drizzle" });
  db = pg as unknown as Db;
}, 60_000);

beforeEach(async () => {
  await db.execute(sql`truncate ${schema.user}, ${schema.passages} cascade`);
  for (const u of [ALICE, BOB]) await db.insert(schema.user).values({ id: u.id, name: u.name, email: u.email });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

/** Handlers as `who` would call them (the user always comes from the session). */
const as = (who: SignedInUser | null, enabled = true) => {
  const deps = { db: () => db, user: async () => who, enabled: () => enabled };
  return { me: createMeHandler(deps), data: createDataHandlers(deps), del: createDeleteHandler(deps) };
};
const put = (body: unknown) => new Request("http://localhost/api/me/data", { method: "PUT", body: JSON.stringify(body) });
const get = () => new Request("http://localhost/api/me/data");
const t = (day: number) => new Date(Date.UTC(2026, 11, day, 10));
const reading = (passageId: string, day: number) => ({
  passageId,
  topicId: "space",
  completedAt: t(day).toISOString(),
  saidCount: 0,
  wordCount: 80,
});
const word = (term: string) => ({ term, passageId: "p", source: "vocabulary" as const });

describe("GET /api/me", () => {
  it("says whether accounts are on, and who is signed in", async () => {
    expect(await (await as(ALICE, false).me(get())).json()).toEqual({ enabled: false, user: null });
    expect(await (await as(null).me(get())).json()).toEqual({ enabled: true, user: null });
    expect(await (await as(ALICE).me(get())).json()).toEqual({ enabled: true, user: ALICE });
  });
});

describe("syncing history and words", () => {
  it("needs a signed-in user", async () => {
    expect((await as(null).data.GET(get())).status).toBe(401);
    expect((await as(null).data.PUT(put({ history: EMPTY_HISTORY, words: EMPTY_WORDS }))).status).toBe(401);
  });

  it("rejects data that isn't a valid history and word list", async () => {
    expect((await as(ALICE).data.PUT(put({ history: { v: 9 }, words: EMPTY_WORDS }))).status).toBe(400);
    expect((await as(ALICE).data.PUT(new Request("http://localhost", { method: "PUT", body: "nope" }))).status).toBe(400);
  });

  it("the first sign-in brings what was read anonymously into the account", async () => {
    const phone = { history: recordCompletion(EMPTY_HISTORY, reading("a", 1)), words: saveWord(EMPTY_WORDS, word("axis"), t(1)) };
    const res = await as(ALICE).data.PUT(put(phone));
    expect(res.status).toBe(200);
    const stored = await (await as(ALICE).data.GET(get())).json();
    expect(stored.history.readings.map((r: { passageId: string }) => r.passageId)).toEqual(["a"]);
    expect(stored.words.words.map((w: { term: string }) => w.term)).toEqual(["axis"]);
  });

  it("two devices end up with the same streak, words and quiz answers", async () => {
    const phone = {
      history: recordQuiz(recordCompletion(EMPTY_HISTORY, reading("a", 1)), "a", true),
      words: saveWord(EMPTY_WORDS, word("axis"), t(1)),
    };
    const laptop = { history: recordCompletion(EMPTY_HISTORY, reading("b", 2)), words: saveWord(EMPTY_WORDS, word("orbit"), t(2)) };
    await as(ALICE).data.PUT(put(phone));
    const merged = await (await as(ALICE).data.PUT(put(laptop))).json(); // the laptop gets the phone's data back
    expect(merged.history.readings.map((r: { passageId: string }) => r.passageId)).toEqual(["a", "b"]);
    expect(merged.history.readings[0].quizCorrect).toBe(true);
    expect(merged.words.words.map((w: { term: string }) => w.term)).toEqual(["axis", "orbit"]);
  });

  it("a word removed on one device stays removed", async () => {
    const saved = saveWord(EMPTY_WORDS, word("axis"), t(1));
    await as(ALICE).data.PUT(put({ history: EMPTY_HISTORY, words: saved }));
    await as(ALICE).data.PUT(put({ history: EMPTY_HISTORY, words: removeWord(saved, "axis", t(2)) }));
    // The other device still has its old copy, and syncs it
    const after = await (await as(ALICE).data.PUT(put({ history: EMPTY_HISTORY, words: saved }))).json();
    expect(after.words.words).toEqual([]);
  });

  it("one user can never read or change another user's data", async () => {
    await as(ALICE).data.PUT(put({ history: recordCompletion(EMPTY_HISTORY, reading("secret", 1)), words: EMPTY_WORDS }));
    expect((await (await as(BOB).data.GET(get())).json()).history.readings).toEqual([]);
    await as(BOB).data.PUT(put({ history: recordCompletion(EMPTY_HISTORY, reading("bob", 1)), words: EMPTY_WORDS }));
    const alice = await (await as(ALICE).data.GET(get())).json();
    expect(alice.history.readings.map((r: { passageId: string }) => r.passageId)).toEqual(["secret"]);
  });
});

describe("DELETE /api/me", () => {
  it("deletes the account and all of its data; its passages stay, without an owner", async () => {
    await as(ALICE).data.PUT(put({ history: recordCompletion(EMPTY_HISTORY, reading("a", 1)), words: EMPTY_WORDS }));
    await db.insert(schema.session).values({ id: "s1", token: "tok", userId: ALICE.id, expiresAt: t(30), updatedAt: t(1) });
    const p = Passage.parse({ ...goodPassage(), id: "11111111-1111-4111-8111-111111111111", topicId: "nature", source: "ai" });
    await sharePassage(db, p, null, ALICE.id);

    expect((await as(ALICE).del(new Request("http://localhost/api/me", { method: "DELETE" }))).status).toBe(204);
    expect(await db.select().from(schema.user).where(eq(schema.user.id, ALICE.id))).toEqual([]);
    expect(await db.select().from(schema.userData)).toEqual([]);
    expect(await db.select().from(schema.session)).toEqual([]);
    const [passage] = await db.select().from(schema.passages);
    expect(passage.ownerId).toBeNull();
    expect(await db.select().from(schema.user).where(eq(schema.user.id, BOB.id))).toHaveLength(1); // nobody else
  });

  it("needs a signed-in user", async () => {
    expect((await as(null).del(new Request("http://localhost/api/me", { method: "DELETE" }))).status).toBe(401);
  });
});

describe("the daily limit with an account (§4.4)", () => {
  const quota = createQuota(new MemoryStore(), {
    limit: 10,
    ipLimit: 30,
    userLimit: 10,
    timeZone: "Asia/Riyadh",
    salt: "t",
    now: () => new Date(),
    secureCookie: true,
  });
  const device = (n: number) =>
    new Request("http://localhost/api/passages/generate", {
      method: "POST",
      headers: { "x-forwarded-for": `198.51.100.${n}`, cookie: `ss_vid=00000000-0000-4000-8000-00000000000${n}` },
      body: JSON.stringify({ topicId: "nature" }),
    });

  it("two devices share one account's 10, and a generated passage records its owner", async () => {
    const POST = createGenerateHandler({
      models: () => [scriptedModel(goodPassage())],
      quota: () => quota,
      db: () => db,
      userId: async () => ALICE.id,
    });
    for (let i = 0; i < 6; i++) expect((await POST(device(1))).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await POST(device(2))).status).toBe(200);
    expect((await POST(device(2))).status).toBe(429); // the account's 10 are used, though device 2 made only 4

    const left = await createQuotaHandler({ quota: () => quota, userId: async () => ALICE.id })(device(3));
    expect((await left.json()).remaining).toBe(0);
    const [row] = await db.select({ ownerId: schema.passages.ownerId }).from(schema.passages).limit(1);
    expect(row.ownerId).toBe(ALICE.id);
  });
});
