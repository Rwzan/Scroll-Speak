import "server-only";
import { eq, sql } from "drizzle-orm";
import { defaultDb, type Db } from "@/db";
import { user as users, userData } from "@/db/schema";
import { accountsConfigured, userFromRequest, type SignedInUser } from "@/lib/auth";
import { EMPTY_HISTORY } from "@/lib/progress";
import { mergeData, parseData, type SyncedData } from "@/lib/sync";
import { EMPTY_WORDS } from "@/lib/words";

/**
 * The signed-in reader's own endpoints (ADR-29, ADR-30), as factories so the
 * tests can pass a database and a user. The user always comes from the
 * session, never from what the browser sends (§4.7).
 */
export type MeDeps = {
  db: () => Db | null;
  user: (req: Request) => Promise<SignedInUser | null>;
  enabled: () => boolean;
};

const defaults: MeDeps = { db: defaultDb, user: userFromRequest, enabled: () => accountsConfigured() };

/** A reader's whole history and word list: generous, but bounded. */
const MAX_BODY_BYTES = 2_000_000;
const noStore = { "Cache-Control": "no-store" };

/** GET /api/me: are accounts on, and who is signed in. */
export function createMeHandler(deps: MeDeps = defaults) {
  return async function GET(req: Request): Promise<Response> {
    const enabled = deps.enabled();
    const user = enabled ? await deps.user(req) : null;
    return Response.json({ enabled, user }, { headers: noStore });
  };
}

async function load(db: Db, userId: string): Promise<SyncedData> {
  const [row] = await db.select().from(userData).where(eq(userData.userId, userId)).limit(1);
  return parseData(row) ?? { history: EMPTY_HISTORY, words: EMPTY_WORDS };
}

/** GET /api/me/data: the synced history and words. PUT: merge this browser's copy in, get the result. */
export function createDataHandlers(deps: MeDeps = defaults) {
  async function signedIn(req: Request) {
    const db = deps.db();
    const user = db && deps.enabled() ? await deps.user(req) : null;
    return db && user ? { db, user } : null;
  }

  return {
    async GET(req: Request): Promise<Response> {
      const who = await signedIn(req);
      if (!who) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
      return Response.json(await load(who.db, who.user.id), { headers: noStore });
    },

    async PUT(req: Request): Promise<Response> {
      const who = await signedIn(req);
      if (!who) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
      const text = await req.text();
      const incoming = text.length <= MAX_BODY_BYTES ? parseData(safeJson(text)) : null;
      if (!incoming) return Response.json({ error: "invalid_request" }, { status: 400, headers: noStore });

      // Merge, never overwrite: another device may have written since this one last synced.
      const merged = mergeData(await load(who.db, who.user.id), incoming);
      await who.db
        .insert(userData)
        .values({ userId: who.user.id, ...merged, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: userData.userId,
          set: { history: merged.history, words: merged.words, updatedAt: sql`now()` },
        });
      return Response.json(merged, { headers: noStore });
    },
  };
}

/**
 * DELETE /api/me: deletes the account and everything stored for it (sessions,
 * the Google link, history and words). Passages it generated stay in the
 * shared library without an owner (§4.3).
 */
export function createDeleteHandler(deps: MeDeps = defaults) {
  return async function DELETE(req: Request): Promise<Response> {
    const db = deps.db();
    const user = db && deps.enabled() ? await deps.user(req) : null;
    if (!db || !user) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
    await db.delete(users).where(eq(users.id, user.id));
    return new Response(null, { status: 204, headers: noStore });
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
