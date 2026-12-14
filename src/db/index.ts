import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Any Drizzle Postgres database with our schema: Neon in production, PGlite in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** DATABASE_URL, or POSTGRES_URL (both are set by the Vercel Neon integration). */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.DATABASE_URL || env.POSTGRES_URL || undefined;
}

let instance: Db | null | undefined;

/**
 * The app's database, or null when none is configured (local development,
 * CI, end-to-end tests): the shared library is then simply empty and
 * generated passages stay in the browser, as before.
 */
export function defaultDb(): Db | null {
  if (instance !== undefined) return instance;
  const url = databaseUrl();
  instance = url ? (drizzle({ client: neon(url), schema }) as unknown as Db) : null;
  return instance;
}
