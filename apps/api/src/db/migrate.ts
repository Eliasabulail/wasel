import { existsSync, readdirSync, readFileSync } from "fs";
import { join } from "path";
import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { createSeedState } from "../store";
import * as schema from "./schema";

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

const branchIdFor = (tenantId: string) => `br-${tenantId}`;
const zoneIdFor = (tenantId: string, zone: string) =>
  `zone-${tenantId}-${zone.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

/**
 * Seed the demo data (same rows as the in-memory demo) only when the tenants
 * table is empty, in one transaction under an advisory lock. Restarts and
 * concurrent boots therefore never duplicate seed rows. Returns true when
 * seeding happened.
 */
export async function seedIfEmpty(pool: Pool): Promise<boolean> {
  const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('wasel_seed'))`);
    const existing = await tx.select({ id: schema.tenants.id }).from(schema.tenants).limit(1);
    if (existing.length > 0) return false;

    const state = createSeedState();
    const tenants = [...state.tenants.values()];
    await tx.insert(schema.tenants).values(tenants.map((t) => ({
      id: t.id, name: t.name, plan: t.plan, branch: t.branch,
      maxAttempts: t.maxAttempts, brandingColor: t.brandingColor,
    })));
    await tx.insert(schema.branches).values(tenants.map((t) => ({
      id: branchIdFor(t.id), tenantId: t.id, name: t.branch,
    })));
    const users = [...state.users.values()];
    await tx.insert(schema.users).values(users.map((u) => ({
      id: u.id, tenantId: u.tenantId, name: u.name, email: u.email,
      passwordHash: u.passwordHash,
    })));
    await tx.insert(schema.merchants).values([...state.merchants.values()].map((m) => ({
      id: m.id, tenantId: m.tenantId, name: m.name, contact: m.contact,
    })));
    await tx.insert(schema.memberships).values(users.map((u) => ({
      id: `mem-${u.id}`, tenantId: u.tenantId, userId: u.id, role: u.role,
      branchId: branchIdFor(u.tenantId), merchantId: u.merchantId ?? null,
    })));
    const zoneKeys = new Map<string, { id: string; tenantId: string; name: string }>();
    for (const rule of state.priceRules) {
      const id = zoneIdFor(rule.tenantId, rule.zone);
      zoneKeys.set(id, { id, tenantId: rule.tenantId, name: rule.zone });
    }
    await tx.insert(schema.zones).values([...zoneKeys.values()]);
    await tx.insert(schema.priceRules).values(state.priceRules.map((r) => ({
      id: r.id, tenantId: r.tenantId, zoneId: zoneIdFor(r.tenantId, r.zone),
      zone: r.zone, serviceType: r.serviceType, currency: r.currency,
      baseFeeMinor: r.baseFeeMinor, perKgMinor: r.perKgMinor,
    })));
    await tx.insert(schema.shipments).values([...state.shipments.values()].map((s) => ({
      id: s.id, tenantId: s.tenantId, branchId: branchIdFor(s.tenantId),
      merchantId: s.merchantId, merchantName: s.merchantName,
      trackingNumber: s.trackingNumber, trackingToken: s.trackingToken,
      externalOrderId: s.externalOrderId ?? null,
      recipientName: s.recipientName, recipientPhone: s.recipientPhone,
      city: s.city, area: s.area, landmark: s.landmark, notes: s.notes,
      lat: s.lat === undefined ? null : String(s.lat),
      lng: s.lng === undefined ? null : String(s.lng),
      zone: s.zone, weightKg: String(s.weightKg), serviceType: s.serviceType,
      status: s.status, driverId: s.driverId ?? null, driverName: s.driverName ?? null,
      deliveryFeeMinor: s.deliveryFeeMinor, codMinor: s.codMinor, currency: s.currency,
      attempts: s.attempts, proofType: s.proofType ?? null, proofCode: s.proofCode,
      collectedMinor: s.collectedMinor ?? null,
      collectedCurrency: s.collectedCurrency ?? null,
      stopOrder: s.stopOrder, settled: s.settled,
      idempotencyKey: s.idempotencyKey ?? null, version: s.version,
      createdAt: new Date(s.createdAt), updatedAt: new Date(s.updatedAt),
    })));
    await tx.insert(schema.shipmentEvents).values(state.events.map((e) => ({
      id: e.id, tenantId: e.tenantId, shipmentId: e.shipmentId,
      fromStatus: e.from, toStatus: e.to, actorId: e.actorId,
      actorName: e.actorName, reason: e.reason ?? null,
      clientEventId: e.clientEventId ?? null, createdAt: new Date(e.createdAt),
    })));
    if (state.proofs.length) {
      await tx.insert(schema.proofs).values(state.proofs.map((p) => ({
        id: p.id, tenantId: p.tenantId, shipmentId: p.shipmentId, type: p.type,
        filePath: p.filePath ?? null, signatureData: p.signatureData ?? null,
        codeVerified: p.codeVerified ?? null, actorId: p.actorId,
        createdAt: new Date(p.createdAt),
      })));
    }
    if (state.collections.length) {
      await tx.insert(schema.cashCollections).values(state.collections.map((c) => ({
        id: c.id, tenantId: c.tenantId, shipmentId: c.shipmentId, driverId: c.driverId,
        amountMinor: c.amountMinor, currency: c.currency,
        expectedMinor: c.expectedMinor, differenceMinor: c.differenceMinor,
        handoverId: c.handoverId ?? null, createdAt: new Date(c.createdAt),
      })));
    }
    await tx.insert(schema.driverHandovers).values(state.handovers.map((h) => ({
      id: h.id, tenantId: h.tenantId, driverId: h.driverId, driverName: h.driverName,
      date: h.date, currency: h.currency, expectedMinor: h.expectedMinor,
      receivedMinor: h.receivedMinor ?? null, differenceMinor: h.differenceMinor ?? null,
      status: h.status, approverName: h.approverName ?? null,
      createdAt: new Date(h.createdAt),
    })));
    if (state.notifications.length) {
      await tx.insert(schema.notifications).values(state.notifications.map((n) => ({
        id: n.id, tenantId: n.tenantId, shipmentId: n.shipmentId,
        channel: n.channel, message: n.message, createdAt: new Date(n.createdAt),
      })));
    }
    // Keep generated tracking numbers ahead of every seeded TRK number.
    await tx.execute(sql`
      select setval('tracking_number_seq',
        greatest(10500, coalesce((
          select max(substring(tracking_number from 5)::bigint)
          from shipments where tracking_number ~ '^TRK-[0-9]+$'
        ), 10500)), true)`);
    return true;
  });
}
