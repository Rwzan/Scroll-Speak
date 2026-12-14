/**
 * Applies the SQL migrations in drizzle/ before `next build` (ADR-28).
 * On Vercel, DATABASE_URL points at this deployment's Neon database (a
 * branch of its own for previews), so the schema is always ready before the
 * new code goes live. Without a database (local, CI, e2e) it does nothing.
 * A failed migration fails the build: better than deploying code the schema
 * can't serve.
 *
 *   npx drizzle-kit generate --name <change>   # after editing src/db/schema.ts
 */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.log("[migrate] No DATABASE_URL: skipped (the shared library is off).");
} else {
  await migrate(drizzle({ client: neon(url) }), { migrationsFolder: "drizzle" });
  console.log("[migrate] The database schema is up to date.");
}
