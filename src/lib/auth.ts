import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { databaseUrl, defaultDb, type Db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Optional accounts (ARCHITECTURE.md §4, ADR-29): Better Auth with Google,
 * sessions in Postgres. Signing in only adds syncing; everything works
 * without it. Off unless the database, the Google client and the secret are
 * all configured.
 */

export function accountsConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(databaseUrl(env) && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.BETTER_AUTH_SECRET);
}

export function createAuth(db: Db, env: NodeJS.ProcessEnv = process.env) {
  const vercelUrl = env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined;
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL || vercelUrl,
    trustedOrigins: [env.BETTER_AUTH_URL, vercelUrl].filter((x): x is string => Boolean(x)),
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 60, // 60 days: a reading habit app should not keep asking
      updateAge: 60 * 60 * 24, // extended at most once a day
    },
    plugins: [nextCookies()], // keep last
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null | undefined;

/** The app's auth, or null when accounts are not configured. */
export function getAuth(): Auth | null {
  if (instance !== undefined) return instance;
  const db = defaultDb();
  instance = db && accountsConfigured() ? createAuth(db) : null;
  return instance;
}

export type SignedInUser = { id: string; name: string; email: string; image: string | null };

/** The signed-in user for a request, or null (signed out, accounts off, or the session check failed). */
export async function userFromRequest(req: Request): Promise<SignedInUser | null> {
  return userFromHeaders(req.headers);
}

export async function userFromHeaders(headers: Headers): Promise<SignedInUser | null> {
  const auth = getAuth();
  if (!auth) return null;
  try {
    const session = await auth.api.getSession({ headers });
    if (!session) return null;
    const { id, name, email, image } = session.user;
    return { id, name, email, image: image ?? null };
  } catch (e) {
    console.error("[auth] session check failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
