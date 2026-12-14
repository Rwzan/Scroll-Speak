import { defineConfig } from "drizzle-kit";

/** `npx drizzle-kit generate` writes SQL migrations to drizzle/ (committed). They run at deploy: scripts/migrate.ts. */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
