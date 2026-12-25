import { Logger } from "@nestjs/common";
import { and, asc, eq, inArray, isNull, sql, SQL } from "drizzle-orm";
import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, PoolConfig } from "pg";
import { Currency, Role, ServiceType, ShipmentEvent, ShipmentStatus } from "@wasel/shared";
import {
  ApiKey, AuditEntry, CashCollection, ChangeTimeRequest, domainErr, Handover,
  InternalShipment, Merchant, NotificationLog, PriceRule, Proof, Settlement,
  SyncConflict, Tenant, uid, User, Webhook, WebhookDelivery,
} from "./domain";
import {
  InMemoryRepository, Repository, SettlementItemInput, ShipmentChange, TenantContext,
} from "./repository";
import { runMigrations } from "./db/migrate";
import * as schema from "./db/schema";

type Db = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Pool config for a DATABASE_URL. Supabase pooler endpoints need TLS; the
 *  sslmode query parameter is removed so it cannot override the explicit
 *  ssl option (pg-connection-string treats sslmode=require as verify-full,
 *  which fails against the pooler certificate chain from some hosts). */
export function poolConfigForUrl(databaseUrl: string): PoolConfig {
  let connectionString = databaseUrl;
  let ssl: PoolConfig["ssl"];
  try {
    const url = new URL(databaseUrl);
    const sslmode = url.searchParams.get("sslmode");
    const needsSsl = /supabase\.(co|com)$/.test(url.hostname)
      || (sslmode !== null && sslmode !== "disable");
    if (needsSsl) ssl = { rejectUnauthorized: false };
    if (sslmode !== null) {
      url.searchParams.delete("sslmode");
      connectionString = url.toString();
    }
  } catch {
    // Leave an unparseable URL to pg, which reports a clear error on connect.
  }
  return {
    connectionString,
    ssl,
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  };
}

export function storageLabelForEnv(env: NodeJS.ProcessEnv = process.env): string {
  return env.DATABASE_URL ? "postgres (Supabase)" : "in-memory";
}

/** DATABASE_URL set -> Postgres (Supabase); unset -> in-memory (empty). */
export function createRepositoryFromEnv(env: NodeJS.ProcessEnv = process.env): Repository {
  if (env.DATABASE_URL) return new PostgresRepository(env.DATABASE_URL);
  return new InMemoryRepository();
}

const iso = (d: Date | string): string => (d instanceof Date ? d : new Date(d)).toISOString();
const num = (v: string | number | null): number | undefined =>
  v === null ? undefined : Number(v);

function toTenant(r: typeof schema.tenants.$inferSelect): Tenant {
  return {
    id: r.id, name: r.name, plan: r.plan, branch: r.branch,
    maxAttempts: r.maxAttempts, brandingColor: r.brandingColor,
  };
}
function toMerchant(r: typeof schema.merchants.$inferSelect): Merchant {
  return { id: r.id, tenantId: r.tenantId, name: r.name, contact: r.contact };
}
function toShipment(r: typeof schema.shipments.$inferSelect): InternalShipment {
  return {
    id: r.id, tenantId: r.tenantId, merchantId: r.merchantId, merchantName: r.merchantName,
    trackingNumber: r.trackingNumber, trackingToken: r.trackingToken,
    externalOrderId: r.externalOrderId ?? undefined,
    recipientName: r.recipientName, recipientPhone: r.recipientPhone,
    city: r.city, area: r.area, landmark: r.landmark, notes: r.notes,
    lat: num(r.lat), lng: num(r.lng), zone: r.zone, weightKg: Number(r.weightKg),
    serviceType: r.serviceType as ServiceType, status: r.status as ShipmentStatus,
    driverId: r.driverId ?? undefined, driverName: r.driverName ?? undefined,
    deliveryFeeMinor: r.deliveryFeeMinor, codMinor: r.codMinor,
    currency: r.currency as Currency, attempts: r.attempts,
    proofType: (r.proofType ?? undefined) as InternalShipment["proofType"],
    collectedMinor: r.collectedMinor ?? undefined,
    collectedCurrency: (r.collectedCurrency ?? undefined) as Currency | undefined,
    stopOrder: r.stopOrder, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt),
    version: r.version, proofCode: r.proofCode, settled: r.settled,
    idempotencyKey: r.idempotencyKey ?? undefined,
  };
}
function shipmentValues(s: InternalShipment): typeof schema.shipments.$inferInsert {
  return {
    id: s.id, tenantId: s.tenantId, merchantId: s.merchantId, merchantName: s.merchantName,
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
  };
}
function toEvent(r: typeof schema.shipmentEvents.$inferSelect): ShipmentEvent {
  return {
    id: r.id, tenantId: r.tenantId, shipmentId: r.shipmentId,
    from: (r.fromStatus ?? null) as ShipmentStatus | null,
    to: r.toStatus as ShipmentStatus, actorId: r.actorId, actorName: r.actorName,
    reason: r.reason ?? undefined, clientEventId: r.clientEventId ?? undefined,
    createdAt: iso(r.createdAt),
  };
}
const eventValues = (e: ShipmentEvent): typeof schema.shipmentEvents.$inferInsert => ({
  id: e.id, tenantId: e.tenantId, shipmentId: e.shipmentId, fromStatus: e.from,
  toStatus: e.to, actorId: e.actorId, actorName: e.actorName,
  reason: e.reason ?? null, clientEventId: e.clientEventId ?? null,
  createdAt: new Date(e.createdAt),
});
const notificationValues = (n: NotificationLog): typeof schema.notifications.$inferInsert => ({
  id: n.id, tenantId: n.tenantId, shipmentId: n.shipmentId, channel: n.channel,
  message: n.message, createdAt: new Date(n.createdAt),
});
const auditValues = (a: AuditEntry): typeof schema.auditLog.$inferInsert => ({
  id: a.id, tenantId: a.tenantId, actor: a.actor, action: a.action,
  record: a.record, createdAt: new Date(a.createdAt),
});

/**
 * Postgres implementation (Supabase in production). Every operation runs in
 * a transaction that sets app.tenant_id / app.platform_admin for the RLS
 * policies and, when permitted, SET LOCAL ROLE wasel_app so the policies
 * actually apply (the connecting owner role would otherwise bypass them).
 * Both settings are transaction-local, which is what makes this safe with
 * the Supabase pooler in transaction mode: nothing leaks between requests
 * sharing a pooled connection.
 */
export class PostgresRepository implements Repository {
  readonly storageLabel = "postgres (Supabase)";
  private pool: Pool;
  private db: Db;
  private useAppRole = false;
  private log = new Logger("PostgresRepository");

  constructor(databaseUrl: string) {
    this.pool = new Pool(poolConfigForUrl(databaseUrl));
    this.db = drizzle(this.pool, { schema });
  }

  /** Boot: apply migrations (no data is seeded — the platform admin is
   *  bootstrapped from env by the service), then probe SET ROLE wasel_app. */
  async init(): Promise<void> {
    const applied = await runMigrations(this.pool);
    if (applied.length) this.log.log(`Applied migrations: ${applied.join(", ")}`);
    try {
      await this.db.transaction(async (tx) => {
        await tx.execute(sql`set local role wasel_app`);
        await tx.execute(sql`select set_config('app.platform_admin', 'true', true)`);
        await tx.select({ id: schema.tenants.id }).from(schema.tenants).limit(1);
      });
      this.useAppRole = true;
      this.log.log("Row-level security active (SET LOCAL ROLE wasel_app per transaction)");
    } catch (e) {
      this.useAppRole = false;
      this.log.warn(
        `SET ROLE wasel_app not permitted (${(e as Error).message}); ` +
        "RLS policies exist but the owner connection bypasses them. " +
        "Service-layer tenant filtering still applies.",
      );
    }
  }
  async close(): Promise<void> { await this.pool.end(); }

  private async run<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      if (this.useAppRole) await tx.execute(sql`set local role wasel_app`);
      await tx.execute(sql`
        select set_config('app.tenant_id', ${ctx.tenantId ?? ""}, true),
               set_config('app.platform_admin', ${ctx.platformAdmin ? "true" : "false"}, true)`);
      return fn(tx);
    });
  }
  /** Explicit tenant filter in SQL as well as RLS: defence in depth, and it
   *  keeps behaviour identical when RLS is bypassed by the owner role. */
  private tenantFilter(column: Parameters<typeof eq>[0], ctx: TenantContext): SQL | undefined {
    if (ctx.platformAdmin) return undefined;
    if (ctx.tenantId) return eq(column, ctx.tenantId);
    return sql`false`;
  }

  async listTenants(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = ctx.platformAdmin
        ? await tx.select().from(schema.tenants)
        : await tx.select().from(schema.tenants)
            .where(ctx.tenantId ? eq(schema.tenants.id, ctx.tenantId) : sql`false`);
      return rows.map(toTenant);
    });
  }
  async getTenant(ctx: TenantContext, id: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.tenants)
        .where(and(eq(schema.tenants.id, id),
          ctx.platformAdmin ? undefined : ctx.tenantId ? eq(schema.tenants.id, ctx.tenantId) : sql`false`))
        .limit(1);
      return rows[0] ? toTenant(rows[0]) : undefined;
    });
  }
  async insertTenant(ctx: TenantContext, tenant: Tenant) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.tenants).values({
        id: tenant.id, name: tenant.name, plan: tenant.plan, branch: tenant.branch,
        maxAttempts: tenant.maxAttempts, brandingColor: tenant.brandingColor,
      }).onConflictDoNothing();
      await tx.insert(schema.branches).values({
        id: `br-${tenant.id}`, tenantId: tenant.id, name: tenant.branch,
      }).onConflictDoNothing();
    });
  }

  private userQuery(tx: Tx) {
    return tx.select({
      id: schema.users.id, tenantId: schema.users.tenantId,
      tenantName: schema.tenants.name, name: schema.users.name,
      email: schema.users.email, passwordHash: schema.users.passwordHash,
      phone: schema.users.phone, zone: schema.users.zone,
      vehicle: schema.users.vehicle, plate: schema.users.plate,
      active: schema.users.active, lastActivityAt: schema.users.lastActivityAt,
      role: schema.memberships.role, merchantId: schema.memberships.merchantId,
      branch: schema.branches.name,
    }).from(schema.users)
      .innerJoin(schema.tenants, eq(schema.tenants.id, schema.users.tenantId))
      .leftJoin(schema.memberships, and(
        eq(schema.memberships.userId, schema.users.id),
        eq(schema.memberships.tenantId, schema.users.tenantId)))
      .leftJoin(schema.branches, eq(schema.branches.id, schema.memberships.branchId));
  }
  private toUser(r: Awaited<ReturnType<PostgresRepository["userQuery"]>>[number]): User {
    return {
      id: r.id, tenantId: r.tenantId, tenantName: r.tenantName, name: r.name,
      email: r.email, role: (r.role ?? "dispatcher") as Role,
      merchantId: r.merchantId ?? undefined, branch: r.branch ?? undefined,
      phone: r.phone ?? undefined, zone: r.zone ?? undefined,
      vehicle: r.vehicle ?? undefined, plate: r.plate ?? undefined,
      active: r.active ?? true,
      lastActivityAt: r.lastActivityAt ? new Date(r.lastActivityAt).toISOString() : undefined,
      passwordHash: r.passwordHash,
    };
  }
  async listUsers(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await this.userQuery(tx)
        .where(this.tenantFilter(schema.users.tenantId, ctx));
      return rows.map((r) => this.toUser(r));
    });
  }
  async getUser(ctx: TenantContext, id: string) {
    return this.run(ctx, async (tx) => {
      const rows = await this.userQuery(tx).where(and(
        eq(schema.users.id, id), this.tenantFilter(schema.users.tenantId, ctx))).limit(1);
      return rows[0] ? this.toUser(rows[0]) : undefined;
    });
  }
  async getUserByEmail(ctx: TenantContext, email: string) {
    return this.run(ctx, async (tx) => {
      const rows = await this.userQuery(tx).where(and(
        sql`lower(${schema.users.email}) = ${email.toLowerCase()}`,
        this.tenantFilter(schema.users.tenantId, ctx))).limit(1);
      return rows[0] ? this.toUser(rows[0]) : undefined;
    });
  }
  async insertUser(ctx: TenantContext, user: User) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.users).values({
        id: user.id, tenantId: user.tenantId, name: user.name, email: user.email,
        passwordHash: user.passwordHash,
        phone: user.phone ?? null, zone: user.zone ?? null,
        vehicle: user.vehicle ?? null, plate: user.plate ?? null,
        active: user.active !== false,
        lastActivityAt: user.lastActivityAt ? new Date(user.lastActivityAt) : null,
      });
      let branchId: string | null = null;
      if (user.branch) {
        branchId = `br-${user.tenantId}`;
        await tx.insert(schema.branches).values({
          id: branchId, tenantId: user.tenantId, name: user.branch,
        }).onConflictDoNothing();
        const rows = await tx.select({ id: schema.branches.id }).from(schema.branches)
          .where(and(eq(schema.branches.tenantId, user.tenantId),
            eq(schema.branches.name, user.branch))).limit(1);
        branchId = rows[0]?.id ?? branchId;
      }
      await tx.insert(schema.memberships).values({
        id: `mem-${user.id}`, tenantId: user.tenantId, userId: user.id,
        role: user.role, branchId, merchantId: user.merchantId ?? null,
      }).onConflictDoUpdate({
        target: [schema.memberships.tenantId, schema.memberships.userId],
        set: { role: user.role, branchId, merchantId: user.merchantId ?? null },
      });
    });
  }

  async updateUser(ctx: TenantContext, user: User) {
    await this.run(ctx, async (tx) => {
      await tx.update(schema.users).set({
        name: user.name, email: user.email, passwordHash: user.passwordHash,
        phone: user.phone ?? null, zone: user.zone ?? null,
        vehicle: user.vehicle ?? null, plate: user.plate ?? null,
        active: user.active !== false,
        lastActivityAt: user.lastActivityAt ? new Date(user.lastActivityAt) : null,
      }).where(eq(schema.users.id, user.id));
      await tx.insert(schema.memberships).values({
        id: `mem-${user.id}`, tenantId: user.tenantId, userId: user.id,
        role: user.role, merchantId: user.merchantId ?? null,
      }).onConflictDoUpdate({
        target: [schema.memberships.tenantId, schema.memberships.userId],
        set: { role: user.role, merchantId: user.merchantId ?? null },
      });
    });
  }
  async insertMerchant(ctx: TenantContext, merchant: Merchant) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.merchants).values({
        id: merchant.id, tenantId: merchant.tenantId,
        name: merchant.name, contact: merchant.contact,
      }).onConflictDoNothing();
    });
  }
  async insertPriceRules(ctx: TenantContext, rules: PriceRule[]) {
    if (!rules.length) return;
    await this.run(ctx, async (tx) => {
      const zoneIdFor = (tenantId: string, zone: string) =>
        `zone-${tenantId}-${zone.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      const zones = new Map<string, { id: string; tenantId: string; name: string }>();
      for (const r of rules) {
        const id = zoneIdFor(r.tenantId, r.zone);
        zones.set(id, { id, tenantId: r.tenantId, name: r.zone });
      }
      await tx.insert(schema.zones).values([...zones.values()]).onConflictDoNothing();
      await tx.insert(schema.priceRules).values(rules.map((r) => ({
        id: r.id, tenantId: r.tenantId, zoneId: zoneIdFor(r.tenantId, r.zone),
        zone: r.zone, serviceType: r.serviceType, currency: r.currency,
        baseFeeMinor: r.baseFeeMinor, perKgMinor: r.perKgMinor,
      }))).onConflictDoNothing();
    });
  }

  async listMerchants(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.merchants)
        .where(this.tenantFilter(schema.merchants.tenantId, ctx));
      return rows.map(toMerchant);
    });
  }
  async getMerchant(ctx: TenantContext, id: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.merchants).where(and(
        eq(schema.merchants.id, id), this.tenantFilter(schema.merchants.tenantId, ctx))).limit(1);
      return rows[0] ? toMerchant(rows[0]) : undefined;
    });
  }

  async listShipments(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.shipments)
        .where(this.tenantFilter(schema.shipments.tenantId, ctx));
      return rows.map(toShipment);
    });
  }
  async getShipment(ctx: TenantContext, id: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.shipments).where(and(
        eq(schema.shipments.id, id), this.tenantFilter(schema.shipments.tenantId, ctx))).limit(1);
      return rows[0] ? toShipment(rows[0]) : undefined;
    });
  }
  async findShipmentByToken(ctx: TenantContext, token: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.shipments)
        .where(eq(schema.shipments.trackingToken, token)).limit(1);
      return rows[0] ? toShipment(rows[0]) : undefined;
    });
  }
  async findShipmentByIdempotency(ctx: TenantContext, tenantId: string, key: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.shipments).where(and(
        eq(schema.shipments.tenantId, tenantId),
        eq(schema.shipments.idempotencyKey, key))).limit(1);
      return rows[0] ? toShipment(rows[0]) : undefined;
    });
  }
  async nextTrackingSeq(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.execute<{ seq: string }>(
        sql`select nextval('tracking_number_seq') as seq`);
      return Number(rows.rows[0]!.seq);
    });
  }
  private async applyChange(tx: Tx, change: ShipmentChange) {
    await tx.insert(schema.shipmentEvents).values(eventValues(change.event));
    if (change.notifications.length)
      await tx.insert(schema.notifications).values(change.notifications.map(notificationValues));
    if (change.collection) {
      const c = change.collection;
      await tx.insert(schema.cashCollections).values({
        id: c.id, tenantId: c.tenantId, shipmentId: c.shipmentId, driverId: c.driverId,
        amountMinor: c.amountMinor, currency: c.currency, expectedMinor: c.expectedMinor,
        differenceMinor: c.differenceMinor, handoverId: c.handoverId ?? null,
        createdAt: new Date(c.createdAt),
      });
    }
    if (change.proof) {
      const p = change.proof;
      await tx.insert(schema.proofs).values({
        id: p.id, tenantId: p.tenantId, shipmentId: p.shipmentId, type: p.type,
        filePath: p.filePath ?? null, signatureData: p.signatureData ?? null,
        codeVerified: p.codeVerified ?? null, actorId: p.actorId,
        createdAt: new Date(p.createdAt),
      });
    }
    if (change.audit) await tx.insert(schema.auditLog).values(auditValues(change.audit));
    if (change.clientEventId) {
      await tx.insert(schema.clientEvents).values({
        clientEventId: change.clientEventId, tenantId: change.shipment.tenantId,
        shipmentId: change.shipment.id, status: "applied",
      }).onConflictDoNothing();
    }
  }
  async insertShipment(ctx: TenantContext, change: ShipmentChange) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.shipments).values(shipmentValues(change.shipment));
      await this.applyChange(tx, change);
    });
  }
  async updateShipment(ctx: TenantContext, shipment: InternalShipment) {
    await this.run(ctx, async (tx) => {
      await tx.update(schema.shipments).set(shipmentValues(shipment))
        .where(and(eq(schema.shipments.id, shipment.id),
          this.tenantFilter(schema.shipments.tenantId, ctx)));
    });
  }
  async saveShipmentChange(ctx: TenantContext, change: ShipmentChange) {
    await this.run(ctx, async (tx) => {
      await tx.update(schema.shipments).set(shipmentValues(change.shipment))
        .where(and(eq(schema.shipments.id, change.shipment.id),
          this.tenantFilter(schema.shipments.tenantId, ctx)));
      await this.applyChange(tx, change);
    });
  }
  async listEvents(ctx: TenantContext, shipmentId?: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.shipmentEvents).where(and(
        this.tenantFilter(schema.shipmentEvents.tenantId, ctx),
        shipmentId ? eq(schema.shipmentEvents.shipmentId, shipmentId) : undefined,
      )).orderBy(asc(schema.shipmentEvents.createdAt));
      return rows.map(toEvent);
    });
  }

  async listPriceRules(ctx: TenantContext, tenantId?: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.priceRules).where(and(
        this.tenantFilter(schema.priceRules.tenantId, ctx),
        tenantId ? eq(schema.priceRules.tenantId, tenantId) : undefined,
      ));
      return rows.map((r): PriceRule => ({
        id: r.id, tenantId: r.tenantId, zone: r.zone,
        serviceType: r.serviceType as ServiceType, baseFeeMinor: r.baseFeeMinor,
        perKgMinor: r.perKgMinor, currency: r.currency as Currency,
      }));
    });
  }

  async listCollections(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.cashCollections)
        .where(this.tenantFilter(schema.cashCollections.tenantId, ctx));
      return rows.map((r): CashCollection => ({
        id: r.id, tenantId: r.tenantId, shipmentId: r.shipmentId, driverId: r.driverId,
        amountMinor: r.amountMinor, currency: r.currency as Currency,
        expectedMinor: r.expectedMinor, differenceMinor: r.differenceMinor,
        handoverId: r.handoverId ?? undefined, createdAt: iso(r.createdAt),
      }));
    });
  }
  private toHandover(r: typeof schema.driverHandovers.$inferSelect): Handover {
    return {
      id: r.id, tenantId: r.tenantId, driverId: r.driverId, driverName: r.driverName,
      date: r.date, currency: r.currency as Currency, expectedMinor: r.expectedMinor,
      receivedMinor: r.receivedMinor ?? undefined,
      differenceMinor: r.differenceMinor ?? undefined,
      status: r.status as Handover["status"], approverName: r.approverName ?? undefined,
      createdAt: iso(r.createdAt),
    };
  }
  async listHandovers(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.driverHandovers)
        .where(this.tenantFilter(schema.driverHandovers.tenantId, ctx));
      return rows.map((r) => this.toHandover(r));
    });
  }
  async getHandover(ctx: TenantContext, id: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.driverHandovers).where(and(
        eq(schema.driverHandovers.id, id),
        this.tenantFilter(schema.driverHandovers.tenantId, ctx))).limit(1);
      return rows[0] ? this.toHandover(rows[0]) : undefined;
    });
  }
  async insertHandover(ctx: TenantContext, handover: Handover, collectionIds: string[]) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.driverHandovers).values({
        id: handover.id, tenantId: handover.tenantId, driverId: handover.driverId,
        driverName: handover.driverName, date: handover.date, currency: handover.currency,
        expectedMinor: handover.expectedMinor, status: handover.status,
        createdAt: new Date(handover.createdAt),
      });
      if (collectionIds.length) {
        // Claim only still-unhanded collections of this tenant; a short
        // count means a concurrent handover won — roll back (throw).
        const claimed = await tx.update(schema.cashCollections)
          .set({ handoverId: handover.id })
          .where(and(inArray(schema.cashCollections.id, collectionIds),
            isNull(schema.cashCollections.handoverId),
            eq(schema.cashCollections.tenantId, handover.tenantId)))
          .returning({ id: schema.cashCollections.id });
        if (claimed.length !== collectionIds.length)
          throw domainErr(409, "Some collections were already handed over; refresh and retry");
      }
    });
  }
  async updateHandover(ctx: TenantContext, handover: Handover, audit?: AuditEntry) {
    await this.run(ctx, async (tx) => {
      await tx.update(schema.driverHandovers).set({
        receivedMinor: handover.receivedMinor ?? null,
        differenceMinor: handover.differenceMinor ?? null,
        status: handover.status, approverName: handover.approverName ?? null,
      }).where(and(eq(schema.driverHandovers.id, handover.id),
        this.tenantFilter(schema.driverHandovers.tenantId, ctx)));
      if (audit) await tx.insert(schema.auditLog).values(auditValues(audit));
    });
  }
  async listSettlements(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.settlements)
        .where(this.tenantFilter(schema.settlements.tenantId, ctx));
      if (!rows.length) return [];
      const items = await tx.select().from(schema.settlementItems)
        .where(inArray(schema.settlementItems.settlementId, rows.map((r) => r.id)));
      return rows.map((r): Settlement => ({
        id: r.id, tenantId: r.tenantId, merchantId: r.merchantId,
        merchantName: r.merchantName, currency: r.currency as Currency,
        codMinor: r.codMinor, feesMinor: r.feesMinor, netMinor: r.netMinor,
        shipmentIds: items.filter((i) => i.settlementId === r.id).map((i) => i.shipmentId),
        status: r.status as Settlement["status"], createdAt: iso(r.createdAt),
      }));
    });
  }
  async insertSettlement(
    ctx: TenantContext, settlement: Settlement,
    items: SettlementItemInput[], audit?: AuditEntry,
  ) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.settlements).values({
        id: settlement.id, tenantId: settlement.tenantId,
        merchantId: settlement.merchantId, merchantName: settlement.merchantName,
        currency: settlement.currency, codMinor: settlement.codMinor,
        feesMinor: settlement.feesMinor, netMinor: settlement.netMinor,
        status: settlement.status, createdAt: new Date(settlement.createdAt),
      });
      if (items.length) {
        await tx.insert(schema.settlementItems).values(items.map((i) => ({
          id: uid("sti"), tenantId: settlement.tenantId, settlementId: settlement.id,
          shipmentId: i.shipmentId, codMinor: i.codMinor, feeMinor: i.feeMinor,
          netMinor: i.codMinor - i.feeMinor,
        })));
        const marked = await tx.update(schema.shipments).set({ settled: true })
          .where(and(inArray(schema.shipments.id, items.map((i) => i.shipmentId)),
            eq(schema.shipments.settled, false),
            eq(schema.shipments.tenantId, settlement.tenantId)))
          .returning({ id: schema.shipments.id });
        if (marked.length !== items.length)
          throw domainErr(409, "Some shipments were already settled; refresh and retry");
      }
      if (audit) await tx.insert(schema.auditLog).values(auditValues(audit));
    });
  }

  private toApiKey(r: typeof schema.apiKeys.$inferSelect): ApiKey {
    return {
      id: r.id, tenantId: r.tenantId, merchantId: r.merchantId, label: r.label,
      keyHash: r.keyHash, prefix: r.prefix, createdAt: iso(r.createdAt), revoked: r.revoked,
    };
  }
  async listApiKeys(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.apiKeys)
        .where(this.tenantFilter(schema.apiKeys.tenantId, ctx));
      return rows.map((r) => this.toApiKey(r));
    });
  }
  async getApiKeyByHash(ctx: TenantContext, keyHash: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.apiKeys)
        .where(eq(schema.apiKeys.keyHash, keyHash)).limit(1);
      return rows[0] ? this.toApiKey(rows[0]) : undefined;
    });
  }
  async insertApiKey(ctx: TenantContext, key: ApiKey) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.apiKeys).values({
        id: key.id, tenantId: key.tenantId, merchantId: key.merchantId,
        label: key.label, keyHash: key.keyHash, prefix: key.prefix,
        revoked: key.revoked, createdAt: new Date(key.createdAt),
      });
    });
  }
  private toWebhook(r: typeof schema.webhooks.$inferSelect): Webhook {
    return {
      id: r.id, tenantId: r.tenantId, merchantId: r.merchantId, url: r.url,
      secret: r.secret, active: r.active,
    };
  }
  async listWebhooks(ctx: TenantContext, merchantId?: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.webhooks).where(and(
        this.tenantFilter(schema.webhooks.tenantId, ctx),
        merchantId ? eq(schema.webhooks.merchantId, merchantId) : undefined,
      ));
      return rows.map((r) => this.toWebhook(r));
    });
  }
  async upsertWebhook(ctx: TenantContext, hook: Webhook) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.insert(schema.webhooks).values({
        id: hook.id, tenantId: hook.tenantId, merchantId: hook.merchantId,
        url: hook.url, secret: hook.secret, active: true,
      }).onConflictDoUpdate({
        target: schema.webhooks.merchantId,
        set: { url: hook.url, active: true },
      }).returning();
      return this.toWebhook(rows[0]!);
    });
  }
  async listWebhookDeliveries(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.webhookDeliveries)
        .where(this.tenantFilter(schema.webhookDeliveries.tenantId, ctx))
        .orderBy(asc(schema.webhookDeliveries.createdAt));
      return rows.map((r): WebhookDelivery => ({
        id: r.id, tenantId: r.tenantId, merchantId: r.merchantId, url: r.url,
        event: r.event, status: r.status as WebhookDelivery["status"],
        httpStatus: r.httpStatus ?? undefined, error: r.error ?? undefined,
        attempts: r.attempts, createdAt: iso(r.createdAt),
      }));
    });
  }
  async insertWebhookDelivery(ctx: TenantContext, delivery: WebhookDelivery) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.webhookDeliveries).values({
        id: delivery.id, tenantId: delivery.tenantId, merchantId: delivery.merchantId,
        url: delivery.url, event: delivery.event, status: delivery.status,
        attempts: delivery.attempts, createdAt: new Date(delivery.createdAt),
      });
    });
  }
  async updateWebhookDelivery(ctx: TenantContext, delivery: WebhookDelivery) {
    await this.run(ctx, async (tx) => {
      await tx.update(schema.webhookDeliveries).set({
        status: delivery.status, httpStatus: delivery.httpStatus ?? null,
        error: delivery.error ?? null, attempts: delivery.attempts,
      }).where(and(eq(schema.webhookDeliveries.id, delivery.id),
        this.tenantFilter(schema.webhookDeliveries.tenantId, ctx)));
    });
  }

  async listNotifications(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.notifications)
        .where(this.tenantFilter(schema.notifications.tenantId, ctx))
        .orderBy(asc(schema.notifications.createdAt));
      return rows.map((r): NotificationLog => ({
        id: r.id, tenantId: r.tenantId, shipmentId: r.shipmentId ?? "",
        channel: r.channel as NotificationLog["channel"], message: r.message,
        createdAt: iso(r.createdAt),
      }));
    });
  }
  async insertChangeTimeRequest(
    ctx: TenantContext, request: ChangeTimeRequest, notifications: NotificationLog[],
  ) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.changeTimeRequests).values({
        id: request.id, tenantId: request.tenantId, shipmentId: request.shipmentId,
        note: request.note, createdAt: new Date(request.createdAt),
      });
      if (notifications.length)
        await tx.insert(schema.notifications).values(notifications.map(notificationValues));
    });
  }
  async insertAudit(ctx: TenantContext, entry: AuditEntry) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.auditLog).values(auditValues(entry));
    });
  }

  async getSessionUserId(ctx: TenantContext, tokenHash: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select({ userId: schema.authSessions.userId })
        .from(schema.authSessions)
        .where(eq(schema.authSessions.tokenHash, tokenHash)).limit(1);
      return rows[0]?.userId;
    });
  }
  async insertSession(ctx: TenantContext, tokenHash: string, userId: string, tenantId: string) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.authSessions).values({ tokenHash, tenantId, userId })
        .onConflictDoUpdate({
          target: schema.authSessions.tokenHash, set: { tenantId, userId },
        });
    });
  }
  async deleteSessionsForUser(ctx: TenantContext, userId: string, exceptTokenHash?: string) {
    await this.run(ctx, async (tx) => {
      await tx.delete(schema.authSessions).where(and(
        eq(schema.authSessions.userId, userId),
        exceptTokenHash ? sql`${schema.authSessions.tokenHash} <> ${exceptTokenHash}` : undefined,
      ));
    });
  }
  async hasClientEvent(ctx: TenantContext, clientEventId: string) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select({ id: schema.clientEvents.clientEventId })
        .from(schema.clientEvents)
        .where(eq(schema.clientEvents.clientEventId, clientEventId)).limit(1);
      return rows.length > 0;
    });
  }
  async listSyncConflicts(ctx: TenantContext) {
    return this.run(ctx, async (tx) => {
      const rows = await tx.select().from(schema.syncConflicts)
        .where(this.tenantFilter(schema.syncConflicts.tenantId, ctx))
        .orderBy(asc(schema.syncConflicts.createdAt));
      return rows.map((r): SyncConflict => ({
        id: r.id, tenantId: r.tenantId, shipmentId: r.shipmentId,
        clientEventId: r.clientEventId, detail: r.detail, createdAt: iso(r.createdAt),
      }));
    });
  }
  async insertSyncConflict(ctx: TenantContext, conflict: SyncConflict) {
    await this.run(ctx, async (tx) => {
      await tx.insert(schema.syncConflicts).values({
        id: conflict.id, tenantId: conflict.tenantId, shipmentId: conflict.shipmentId,
        clientEventId: conflict.clientEventId, detail: conflict.detail,
        createdAt: new Date(conflict.createdAt),
      });
      await tx.insert(schema.clientEvents).values({
        clientEventId: conflict.clientEventId, tenantId: conflict.tenantId,
        shipmentId: conflict.shipmentId, status: "conflict",
      }).onConflictDoNothing();
    });
  }
}
