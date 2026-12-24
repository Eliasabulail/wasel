// Copy SQL migrations next to the compiled API so the boot-time migration
// runner finds them at dist/db/migrations in production.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "dist", "db", "migrations");
mkdirSync(dest, { recursive: true });
cpSync(join(root, "db", "migrations"), dest, { recursive: true });
console.log("Copied migrations to dist/db/migrations");
