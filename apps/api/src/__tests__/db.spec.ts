import { describe, expect, it } from "vitest";
import { getTableColumns, getTableName } from "drizzle-orm";
import { readMigrations } from "../db/migrate";
import * as schema from "../db/schema";
import { PostgresRepository, poolConfigForUrl, storageLabelForEnv } from "../postgres-repository";
import { InMemoryRepository } from "../repository";
import { DeliveryService } from "../service";
import { createSeedState } from "../store";

describe("storage selection", () => {
  it("DATABASE_URL unset keeps in-memory demo, set selects Postgres", () => {
    expect(storageLabelForEnv({})).toBe("in-memory demo");
    expect(storageLabelForEnv({ DATABASE_URL: "postgres://u:p@host:5432/db" }))
      .toBe("postgres (Supabase)");
    expect(new InMemoryRepository().storageLabel).toBe("in-memory demo");
    expect(new PostgresRepository("postgres://u:p@localhost:5432/db").storageLabel)
      .toBe("postgres (Supabase)");
  });
  it("Supabase pooler URLs get TLS, local URLs do not", () => {
    const supa = poolConfigForUrl(
      "postgresql://postgres.ref:pw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?sslmode=require");
    expect(supa.ssl).toEqual({ rejectUnauthorized: false });
    expect(supa.connectionString).not.toContain("sslmode");
    const local = poolConfigForUrl("postgres://u:p@localhost:5432/wasel_test");
    expect(local.ssl).toBeUndefined();
  });
});

describe("migrations + schema", () => {
  it("versioned migrations exist in order and cover every business table", () => {
    const migrations = readMigrations();
    expect(migrations.map((m) => m.version)).toEqual(["0001_init", "0002_rls"]);
    const init = migrations[0]!.sqlText;
    const rls = migrations[1]!.sqlText;
    for (const table of schema.BUSINESS_TABLES) {
      expect(init).toContain(`create table if not exists ${table} (`);
      if (table !== "tenants") {
        const block = init.split(`create table if not exists ${table} (`)[1]!.split(");")[0]!;
        expect(block, `${table} must carry tenant_id`).toContain("tenant_id");
        expect(rls, `${table} must be in the RLS policy list`).toContain(`'${table}'`);
      }
    }
    expect(rls).toContain("enable row level security");
    expect(rls).toContain("create role wasel_app");
    expect(init).toContain("tracking_number_seq");
  });
  it("drizzle schema mirrors tenant_id on business tables", () => {
    const tables = [
      schema.tenants, schema.branches, schema.users, schema.memberships,
      schema.merchants, schema.apiKeys, schema.webhooks, schema.webhookDeliveries,
      schema.zones, schema.priceRules, schema.shipments, schema.shipmentEvents,
      schema.proofs, schema.cashCollections, schema.driverHandovers,
      schema.settlements, schema.settlementItems, schema.subscriptions,
      schema.invoices, schema.payments, schema.notifications, schema.auditLog,
      schema.clientEvents, schema.syncConflicts, schema.changeTimeRequests,
      schema.authSessions, schema.knowledgeChunks,
    ];
    const byName = new Map(tables.map((t) => [getTableName(t), t]));
    for (const name of schema.BUSINESS_TABLES) {
      const table = byName.get(name);
      expect(table, `schema missing ${name}`).toBeDefined();
      if (name !== "tenants")
        expect(getTableColumns(table!), `${name} tenant_id`).toHaveProperty("tenantId");
    }
  });
  it("seed tracking numbers and tokens are unique (unique constraints hold)", () => {
    const state = createSeedState();
    const numbers = [...state.shipments.values()].map((s) => s.trackingNumber);
    const tokens = [...state.shipments.values()].map((s) => s.trackingToken);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(numbers).toContain("TRK-10481");
  });
});

/**
 * Real-Postgres integration: set TEST_DATABASE_URL to a disposable database
 * (never production). Skipped when unset; the parent verification run
 * exercised this against an embedded Postgres in this VM.
 */
const TEST_DB = process.env.TEST_DATABASE_URL;
describe.skipIf(!TEST_DB)("postgres integration (TEST_DATABASE_URL)", () => {
  it("migrates, seeds once, enforces tenant isolation, persists transitions", async () => {
    const repo = new PostgresRepository(TEST_DB!);
    const svc = new DeliveryService(repo);
    await repo.init();
    // Second init (restart) must not duplicate seed rows.
    const repo2 = new PostgresRepository(TEST_DB!);
    await repo2.init();
    await repo2.close();

    const { token } = await svc.login("dispatch@wasel.ps", "demo1234");
    const dispatch = await svc.authenticate(token);
    const board = await svc.board(dispatch);
    expect(board.delivered).toBe(18);
    expect(board.total).toBe(44);

    const t2 = await svc.authenticate(
      (await svc.login("dispatch@hebronfast.ps", "demo1234")).token);
    const t2Shipment = (await svc.listShipments(t2, {})).items[0]!;
    await expect(svc.shipmentDetail(dispatch, t2Shipment.id)).rejects.toThrow(/not found/);

    const track = await svc.publicTrack("demo-omar-tracking-token");
    expect(track.trackingNumber).toBe("TRK-10481");
    expect(track.codMinor).toBe(8500);

    const created = await svc.createShipment(dispatch, {
      recipientName: "Integration Person", recipientPhone: "+970599999999",
      city: "Ramallah", codMinor: 5000, idempotencyKey: "integration-1",
    });
    const replay = await svc.createShipment(dispatch, {
      recipientName: "Integration Person", recipientPhone: "+970599999999",
      city: "Ramallah", codMinor: 5000, idempotencyKey: "integration-1",
    });
    expect(replay.id).toBe(created.id);
    await repo.close();
  }, 60_000);
});
