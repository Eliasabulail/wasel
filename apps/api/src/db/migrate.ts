import { existsSync, readdirSync, readFileSync } from "fs";
import { join } from "path";
import { sql } from "drizzle-orm";
import { Pool } from "pg";

export interface MigrationFile { version: string; path: string; sqlText: string }

/** Migration SQL lives in apps/api/db/migrations and is copied next to the
 *  compiled output (dist/db/migrations) by the api build script. */
export function migrationDir(): string {
  const candidates = [
    join(__dirname, "migrations"),
    join(__dirname, "..", "..", "db", "migrations"),
    join(process.cwd(), "apps", "api", "db", "migrations"),
    join(process.cwd(), "db", "migrations"),
  ];
  for (const dir of candidates) {
    if (existsSync(dir) && readdirSync(dir).some((f) => f.endsWith(".sql"))) return dir;
  }
  throw new Error(`Migration directory not found (looked in: ${candidates.join(", ")})`);
}

export function readMigrations(dir: string = migrationDir()): MigrationFile[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => ({
      version: f.replace(/\.sql$/, ""),
      path: join(dir, f),
      sqlText: readFileSync(join(dir, f), "utf8"),
    }));
}

/**
 * Apply pending migrations idempotently. Each migration runs in its own
 * transaction under an advisory lock, so concurrent API boots cannot race,
 * and applied versions are recorded in schema_migrations. Runs as the
 * connecting (owner) role, before any SET ROLE, so RLS does not block DDL.
 */
export async function runMigrations(pool: Pool): Promise<string[]> {
  const migrations = readMigrations();
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query(
      `create table if not exists schema_migrations (
         version text primary key,
         applied_at timestamptz not null default now()
       )`,
    );
    for (const migration of migrations) {
      await client.query("begin");
      try {
        await client.query("select pg_advisory_xact_lock(hashtext('wasel_migrations'))");
        const seen = await client.query(
          "select 1 from schema_migrations where version = $1", [migration.version],
        );
        if (seen.rowCount === 0) {
          await client.query(migration.sqlText);
          await client.query(
            "insert into schema_migrations (version) values ($1)", [migration.version],
          );
          applied.push(migration.version);
        }
        await client.query("commit");
      } catch (e) {
        await client.query("rollback");
        throw new Error(`Migration ${migration.version} failed: ${(e as Error).message}`);
      }
    }
  } finally {
    client.release();
  }
  return applied;
}
