import { defineConfig } from "drizzle-kit";

/**
 * For future schema changes only. The migrations that actually run at API
 * boot are the hand-written, versioned SQL files in db/migrations (they
 * include RLS policies and the restricted role, which drizzle-kit does not
 * generate). Keep src/db/schema.ts in sync with them.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./db/migrations-generated",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
