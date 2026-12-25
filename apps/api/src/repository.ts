import { ShipmentEvent } from "@wasel/shared";
import {
  ApiKey, AuditEntry, CashCollection, ChangeTimeRequest, domainErr, Handover,
  InternalShipment, Merchant, NotificationLog, PriceRule, Proof, Settlement,
  SyncConflict, Tenant, User, Webhook, WebhookDelivery,
} from "./domain";
import { createEmptyState, InMemoryState } from "./store";

/**
 * Tenant context for one repository call. The service layer always passes the
 * caller's tenant (or platformAdmin for platform admin / auth / public
 * tracking lookups). PostgresRepository turns this into the app.tenant_id /
 * app.platform_admin settings that the row-level-security policies check;
 * InMemoryRepository ignores it because the service filters explicitly.
 */
export interface TenantContext { tenantId?: string; platformAdmin?: boolean }
export const PLATFORM: TenantContext = { platformAdmin: true };
export const tenantCtx = (tenantId: string): TenantContext => ({ tenantId });

export interface ShipmentChange {
  shipment: InternalShipment;
  event: ShipmentEvent;
  notifications: NotificationLog[];
  collection?: CashCollection;
  proof?: Proof;
  audit?: AuditEntry;
  clientEventId?: string;
}
export interface SettlementItemInput { shipmentId: string; codMinor: number; feeMinor: number }

/**
 * Data-access contract for the whole API. Two implementations:
 * InMemoryRepository (default, empty until admin bootstrap) and PostgresRepository (Supabase /
 * Postgres via Drizzle, when DATABASE_URL is set). Bundle methods
 * (saveShipmentChange, insertSettlement, ...) are atomic in Postgres.
 */
export interface Repository {
  readonly storageLabel: string;
  init(): Promise<void>;
  close(): Promise<void>;

  listTenants(ctx: TenantContext): Promise<Tenant[]>;
  getTenant(ctx: TenantContext, id: string): Promise<Tenant | undefined>;
  insertTenant(ctx: TenantContext, tenant: Tenant): Promise<void>;

  listUsers(ctx: TenantContext): Promise<User[]>;
  getUser(ctx: TenantContext, id: string): Promise<User | undefined>;
  getUserByEmail(ctx: TenantContext, email: string): Promise<User | undefined>;
  insertUser(ctx: TenantContext, user: User): Promise<void>;
  updateUser(ctx: TenantContext, user: User): Promise<void>;

  listMerchants(ctx: TenantContext): Promise<Merchant[]>;
  getMerchant(ctx: TenantContext, id: string): Promise<Merchant | undefined>;
  insertMerchant(ctx: TenantContext, merchant: Merchant): Promise<void>;
  insertPriceRules(ctx: TenantContext, rules: PriceRule[]): Promise<void>;

  listShipments(ctx: TenantContext): Promise<InternalShipment[]>;
  getShipment(ctx: TenantContext, id: string): Promise<InternalShipment | undefined>;
  findShipmentByToken(ctx: TenantContext, token: string): Promise<InternalShipment | undefined>;
  findShipmentByIdempotency(ctx: TenantContext, tenantId: string, key: string): Promise<InternalShipment | undefined>;
  nextTrackingSeq(ctx: TenantContext): Promise<number>;
  insertShipment(ctx: TenantContext, change: ShipmentChange): Promise<void>;
  updateShipment(ctx: TenantContext, shipment: InternalShipment): Promise<void>;
  saveShipmentChange(ctx: TenantContext, change: ShipmentChange): Promise<void>;
  listEvents(ctx: TenantContext, shipmentId?: string): Promise<ShipmentEvent[]>;

  listPriceRules(ctx: TenantContext, tenantId?: string): Promise<PriceRule[]>;

  listCollections(ctx: TenantContext): Promise<CashCollection[]>;
  listHandovers(ctx: TenantContext): Promise<Handover[]>;
  getHandover(ctx: TenantContext, id: string): Promise<Handover | undefined>;
  insertHandover(ctx: TenantContext, handover: Handover, collectionIds: string[]): Promise<void>;
  updateHandover(ctx: TenantContext, handover: Handover, audit?: AuditEntry): Promise<void>;
  listSettlements(ctx: TenantContext): Promise<Settlement[]>;
  insertSettlement(ctx: TenantContext, settlement: Settlement, items: SettlementItemInput[], audit?: AuditEntry): Promise<void>;

  listApiKeys(ctx: TenantContext): Promise<ApiKey[]>;
  getApiKeyByHash(ctx: TenantContext, keyHash: string): Promise<ApiKey | undefined>;
  insertApiKey(ctx: TenantContext, key: ApiKey): Promise<void>;
  listWebhooks(ctx: TenantContext, merchantId?: string): Promise<Webhook[]>;
  upsertWebhook(ctx: TenantContext, hook: Webhook): Promise<Webhook>;
  listWebhookDeliveries(ctx: TenantContext): Promise<WebhookDelivery[]>;
  insertWebhookDelivery(ctx: TenantContext, delivery: WebhookDelivery): Promise<void>;
  updateWebhookDelivery(ctx: TenantContext, delivery: WebhookDelivery): Promise<void>;

  listNotifications(ctx: TenantContext): Promise<NotificationLog[]>;
  insertChangeTimeRequest(ctx: TenantContext, request: ChangeTimeRequest, notifications: NotificationLog[]): Promise<void>;
  insertAudit(ctx: TenantContext, entry: AuditEntry): Promise<void>;

  getSessionUserId(ctx: TenantContext, tokenHash: string): Promise<string | undefined>;
  insertSession(ctx: TenantContext, tokenHash: string, userId: string, tenantId: string): Promise<void>;
  /** Revoke every session of a user except, optionally, the current one. */
  deleteSessionsForUser(ctx: TenantContext, userId: string, exceptTokenHash?: string): Promise<void>;
  hasClientEvent(ctx: TenantContext, clientEventId: string): Promise<boolean>;
  listSyncConflicts(ctx: TenantContext): Promise<SyncConflict[]>;
  insertSyncConflict(ctx: TenantContext, conflict: SyncConflict): Promise<void>;
}

const clone = <T>(v: T): T => structuredClone(v);

/** In-memory repository: starts empty, resets on restart. */
export class InMemoryRepository implements Repository {
  readonly storageLabel = "in-memory";
  state: InMemoryState;
  private trackingSeq = 10000;

  constructor(state: InMemoryState = createEmptyState()) { this.state = state; }
  async init(): Promise<void> { /* nothing to seed */ }
  async close(): Promise<void> { /* nothing to close */ }

  async listTenants() { return clone([...this.state.tenants.values()]); }
  async getTenant(_ctx: TenantContext, id: string) { const t = this.state.tenants.get(id); return t ? clone(t) : undefined; }
  async insertTenant(_ctx: TenantContext, tenant: Tenant) { this.state.tenants.set(tenant.id, clone(tenant)); }

  async listUsers() { return clone([...this.state.users.values()]); }
  async getUser(_ctx: TenantContext, id: string) { const u = this.state.users.get(id); return u ? clone(u) : undefined; }
  async getUserByEmail(_ctx: TenantContext, email: string) {
    const u = [...this.state.users.values()].find((r) => r.email === email.toLowerCase());
    return u ? clone(u) : undefined;
  }
  async insertUser(_ctx: TenantContext, user: User) { this.state.users.set(user.id, clone(user)); }
  async updateUser(_ctx: TenantContext, user: User) { this.state.users.set(user.id, clone(user)); }
  async insertMerchant(_ctx: TenantContext, merchant: Merchant) { this.state.merchants.set(merchant.id, clone(merchant)); }
  async insertPriceRules(_ctx: TenantContext, rules: PriceRule[]) { this.state.priceRules.push(...clone(rules)); }

  async listMerchants() { return clone([...this.state.merchants.values()]); }
  async getMerchant(_ctx: TenantContext, id: string) { const m = this.state.merchants.get(id); return m ? clone(m) : undefined; }

  async listShipments() { return clone([...this.state.shipments.values()]); }
  async getShipment(_ctx: TenantContext, id: string) { const s = this.state.shipments.get(id); return s ? clone(s) : undefined; }
  async findShipmentByToken(_ctx: TenantContext, token: string) {
    const s = [...this.state.shipments.values()].find((r) => r.trackingToken === token);
    return s ? clone(s) : undefined;
  }
  async findShipmentByIdempotency(_ctx: TenantContext, tenantId: string, key: string) {
    const s = [...this.state.shipments.values()].find((r) => r.tenantId === tenantId && r.idempotencyKey === key);
    return s ? clone(s) : undefined;
  }
  async nextTrackingSeq() { this.trackingSeq += 1; return this.trackingSeq; }
  async insertShipment(_ctx: TenantContext, change: ShipmentChange) {
    this.state.shipments.set(change.shipment.id, clone(change.shipment));
    this.applyChange(change);
  }
  async updateShipment(_ctx: TenantContext, shipment: InternalShipment) {
    this.state.shipments.set(shipment.id, clone(shipment));
  }
  async saveShipmentChange(_ctx: TenantContext, change: ShipmentChange) {
    this.state.shipments.set(change.shipment.id, clone(change.shipment));
    this.applyChange(change);
  }
  private applyChange(change: ShipmentChange) {
    this.state.events.push(clone(change.event));
    this.state.notifications.push(...clone(change.notifications));
    if (change.collection) this.state.collections.push(clone(change.collection));
    if (change.proof) this.state.proofs.push(clone(change.proof));
    if (change.audit) this.state.audit.push(clone(change.audit));
    if (change.clientEventId) this.state.processedClientEvents.add(change.clientEventId);
  }
  async listEvents(_ctx: TenantContext, shipmentId?: string) {
    return clone(this.state.events.filter((e) => !shipmentId || e.shipmentId === shipmentId));
  }

  async listPriceRules(_ctx: TenantContext, tenantId?: string) {
    return clone(this.state.priceRules.filter((r) => !tenantId || r.tenantId === tenantId));
  }

  async listCollections() { return clone(this.state.collections); }
  async listHandovers() { return clone(this.state.handovers); }
  async getHandover(_ctx: TenantContext, id: string) {
    const h = this.state.handovers.find((r) => r.id === id);
    return h ? clone(h) : undefined;
  }
  async insertHandover(_ctx: TenantContext, handover: Handover, collectionIds: string[]) {
    // Claim only unhanded collections; if a concurrent handover already
    // claimed some, fail instead of double-counting the same cash.
    const claimable = this.state.collections
      .filter((c) => collectionIds.includes(c.id) && !c.handoverId);
    if (claimable.length !== collectionIds.length)
      throw domainErr(409, "Some collections were already handed over; refresh and retry");
    for (const c of claimable) c.handoverId = handover.id;
    this.state.handovers.push(clone(handover));
  }
  async updateHandover(_ctx: TenantContext, handover: Handover, audit?: AuditEntry) {
    const i = this.state.handovers.findIndex((r) => r.id === handover.id);
    if (i >= 0) this.state.handovers[i] = clone(handover);
    if (audit) this.state.audit.push(clone(audit));
  }
  async listSettlements() { return clone(this.state.settlements); }
  async insertSettlement(_ctx: TenantContext, settlement: Settlement, items: SettlementItemInput[], audit?: AuditEntry) {
    // A concurrent settlement may have settled some rows already; fail
    // rather than paying the same COD out twice.
    for (const item of items) {
      const s = this.state.shipments.get(item.shipmentId);
      if (!s || s.settled)
        throw domainErr(409, "Some shipments were already settled; refresh and retry");
    }
    for (const item of items) this.state.shipments.get(item.shipmentId)!.settled = true;
    this.state.settlements.push(clone(settlement));
    if (audit) this.state.audit.push(clone(audit));
  }

  async listApiKeys() { return clone(this.state.apiKeys); }
  async getApiKeyByHash(_ctx: TenantContext, keyHash: string) {
    const k = this.state.apiKeys.find((r) => r.keyHash === keyHash);
    return k ? clone(k) : undefined;
  }
  async insertApiKey(_ctx: TenantContext, key: ApiKey) { this.state.apiKeys.push(clone(key)); }
  async listWebhooks(_ctx: TenantContext, merchantId?: string) {
    return clone(this.state.webhooks.filter((w) => !merchantId || w.merchantId === merchantId));
  }
  async upsertWebhook(_ctx: TenantContext, hook: Webhook) {
    const existing = this.state.webhooks.find((w) => w.merchantId === hook.merchantId);
    if (existing) { existing.url = hook.url; existing.active = true; return clone(existing); }
    this.state.webhooks.push(clone(hook));
    return clone(hook);
  }
  async listWebhookDeliveries() { return clone(this.state.webhookDeliveries); }
  async insertWebhookDelivery(_ctx: TenantContext, delivery: WebhookDelivery) {
    this.state.webhookDeliveries.push(clone(delivery));
  }
  async updateWebhookDelivery(_ctx: TenantContext, delivery: WebhookDelivery) {
    const i = this.state.webhookDeliveries.findIndex((r) => r.id === delivery.id);
    if (i >= 0) this.state.webhookDeliveries[i] = clone(delivery);
  }

  async listNotifications() { return clone(this.state.notifications); }
  async insertChangeTimeRequest(_ctx: TenantContext, request: ChangeTimeRequest, notifications: NotificationLog[]) {
    this.state.changeTimeRequests.push(clone(request));
    this.state.notifications.push(...clone(notifications));
  }
  async insertAudit(_ctx: TenantContext, entry: AuditEntry) { this.state.audit.push(clone(entry)); }

  async getSessionUserId(_ctx: TenantContext, tokenHash: string) { return this.state.tokens.get(tokenHash); }
  async insertSession(_ctx: TenantContext, tokenHash: string, userId: string) {
    this.state.tokens.set(tokenHash, userId);
  }
  async deleteSessionsForUser(_ctx: TenantContext, userId: string, exceptTokenHash?: string) {
    for (const [hash, uid] of this.state.tokens)
      if (uid === userId && hash !== exceptTokenHash) this.state.tokens.delete(hash);
  }
  async hasClientEvent(_ctx: TenantContext, clientEventId: string) {
    return this.state.processedClientEvents.has(clientEventId);
  }
  async listSyncConflicts() { return clone(this.state.syncConflicts); }
  async insertSyncConflict(_ctx: TenantContext, conflict: SyncConflict) {
    this.state.syncConflicts.push(clone(conflict));
    this.state.processedClientEvents.add(conflict.clientEventId);
  }
}
