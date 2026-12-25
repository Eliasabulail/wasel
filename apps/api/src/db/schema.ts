import {
  boolean, index, integer, jsonb, numeric, pgTable, text,
  timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Wasel data model (requirements section 6). Every business table carries
 * tenant_id and has row-level security enabled (db/migrations/0002_rls.sql).
 * Money is integer minor units; currencies are never summed together.
 * IDs are text (the API generates prefixed ids like shp_..., t_..., u_...).
 * The SQL migrations in apps/api/db/migrations are the source of truth for
 * DDL; this schema mirrors them for typed queries and future drizzle-kit use.
 */

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();

export const tenants = pgTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  plan: text("plan").notNull().default("starter"),
  branch: text("branch").notNull().default("Main hub"),
  maxAttempts: integer("max_attempts").notNull().default(3),
  brandingColor: text("branding_color").notNull().default("#141433"),
  currencyDefaults: jsonb("currency_defaults").notNull().default(["ILS", "JOD", "USD"]),
  settings: jsonb("settings").notNull().default({}),
  createdAt: createdAt(),
});

export const branches = pgTable("branches", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  city: text("city"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("branches_tenant_name_uq").on(t.tenantId, t.name)]);

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  phone: text("phone"),
  zone: text("zone"),
  vehicle: text("vehicle"),
  plate: text("plate"),
  active: boolean("active").notNull().default(true),
  lastActivityAt: ts("last_activity_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("users_email_uq").on(t.email), index("users_tenant_idx").on(t.tenantId)]);

export const merchants = pgTable("merchants", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  contact: text("contact").notNull().default(""),
  settlementDetails: jsonb("settlement_details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("merchants_tenant_idx").on(t.tenantId)]);

export const memberships = pgTable("memberships", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  branchId: text("branch_id").references(() => branches.id, { onDelete: "set null" }),
  merchantId: text("merchant_id").references(() => merchants.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("memberships_tenant_user_uq").on(t.tenantId, t.userId),
  index("memberships_user_idx").on(t.userId),
]);

export const apiKeys = pgTable("api_keys", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  merchantId: text("merchant_id").notNull().references(() => merchants.id, { onDelete: "cascade" }),
  label: text("label").notNull().default("API key"),
  keyHash: text("key_hash").notNull(),
  prefix: text("prefix").notNull(),
  revoked: boolean("revoked").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("api_keys_hash_uq").on(t.keyHash), index("api_keys_tenant_idx").on(t.tenantId)]);

export const webhooks = pgTable("webhooks", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  merchantId: text("merchant_id").notNull().references(() => merchants.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  secret: text("secret").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("webhooks_merchant_uq").on(t.merchantId)]);

export const webhookDeliveries = pgTable("webhook_deliveries", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  merchantId: text("merchant_id").notNull().references(() => merchants.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  event: text("event").notNull(),
  status: text("status").notNull().default("pending"),
  httpStatus: integer("http_status"),
  error: text("error"),
  attempts: integer("attempts").notNull().default(1),
  payload: jsonb("payload"),
  createdAt: createdAt(),
}, (t) => [index("webhook_deliveries_tenant_idx").on(t.tenantId, t.createdAt)]);

export const zones = pgTable("zones", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("zones_tenant_name_uq").on(t.tenantId, t.name)]);

export const priceRules = pgTable("price_rules", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  zoneId: text("zone_id").references(() => zones.id, { onDelete: "set null" }),
  zone: text("zone").notNull(),
  serviceType: text("service_type").notNull(),
  currency: text("currency").notNull(),
  baseFeeMinor: integer("base_fee_minor").notNull(),
  perKgMinor: integer("per_kg_minor").notNull(),
  weightBandKg: numeric("weight_band_kg"),
  createdAt: createdAt(),
}, (t) => [index("price_rules_lookup_idx").on(t.tenantId, t.zone, t.serviceType, t.currency)]);

export const shipments = pgTable("shipments", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  branchId: text("branch_id").references(() => branches.id, { onDelete: "set null" }),
  merchantId: text("merchant_id").notNull().references(() => merchants.id, { onDelete: "restrict" }),
  merchantName: text("merchant_name").notNull(),
  trackingNumber: text("tracking_number").notNull(),
  trackingToken: text("tracking_token").notNull(),
  externalOrderId: text("external_order_id"),
  recipientName: text("recipient_name").notNull(),
  recipientPhone: text("recipient_phone").notNull(),
  city: text("city").notNull(),
  area: text("area").notNull().default(""),
  landmark: text("landmark").notNull().default(""),
  notes: text("notes").notNull().default(""),
  lat: numeric("lat"),
  lng: numeric("lng"),
  zone: text("zone").notNull(),
  weightKg: numeric("weight_kg").notNull().default("1"),
  serviceType: text("service_type").notNull().default("standard"),
  status: text("status").notNull().default("created"),
  driverId: text("driver_id").references(() => users.id, { onDelete: "set null" }),
  driverName: text("driver_name"),
  deliveryFeeMinor: integer("delivery_fee_minor").notNull(),
  codMinor: integer("cod_minor").notNull().default(0),
  currency: text("currency").notNull().default("ILS"),
  attempts: integer("attempts").notNull().default(0),
  proofType: text("proof_type"),
  proofCode: text("proof_code").notNull(),
  collectedMinor: integer("collected_minor"),
  collectedCurrency: text("collected_currency"),
  stopOrder: integer("stop_order").notNull().default(99),
  settled: boolean("settled").notNull().default(false),
  idempotencyKey: text("idempotency_key"),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("shipments_tracking_number_uq").on(t.trackingNumber),
  uniqueIndex("shipments_tracking_token_uq").on(t.trackingToken),
  index("shipments_board_idx").on(t.tenantId, t.status),
  index("shipments_driver_idx").on(t.tenantId, t.driverId, t.status),
  index("shipments_merchant_idx").on(t.merchantId, t.status, t.settled),
  index("shipments_created_idx").on(t.tenantId, t.createdAt),
]);

export const shipmentEvents = pgTable("shipment_events", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  actorId: text("actor_id").notNull(),
  actorName: text("actor_name").notNull(),
  reason: text("reason"),
  clientEventId: text("client_event_id"),
  location: jsonb("location"),
  createdAt: createdAt(),
}, (t) => [
  index("shipment_events_shipment_idx").on(t.shipmentId, t.createdAt),
  index("shipment_events_tenant_idx").on(t.tenantId, t.toStatus),
]);

export const proofs = pgTable("proofs", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  filePath: text("file_path"),
  signatureData: text("signature_data"),
  codeVerified: boolean("code_verified"),
  actorId: text("actor_id").notNull(),
  createdAt: createdAt(),
}, (t) => [index("proofs_shipment_idx").on(t.shipmentId)]);

export const driverHandovers = pgTable("driver_handovers", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  driverId: text("driver_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  driverName: text("driver_name").notNull(),
  date: text("date").notNull(),
  currency: text("currency").notNull(),
  expectedMinor: integer("expected_minor").notNull(),
  receivedMinor: integer("received_minor"),
  differenceMinor: integer("difference_minor"),
  status: text("status").notNull().default("pending"),
  approverName: text("approver_name"),
  createdAt: createdAt(),
}, (t) => [index("handovers_tenant_status_idx").on(t.tenantId, t.status)]);

export const cashCollections = pgTable("cash_collections", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "restrict" }),
  driverId: text("driver_id").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull(),
  expectedMinor: integer("expected_minor").notNull(),
  differenceMinor: integer("difference_minor").notNull().default(0),
  handoverId: text("handover_id").references(() => driverHandovers.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("collections_driver_idx").on(t.driverId, t.currency, t.handoverId),
  index("collections_tenant_idx").on(t.tenantId, t.createdAt),
]);

export const settlements = pgTable("settlements", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  merchantId: text("merchant_id").notNull().references(() => merchants.id, { onDelete: "restrict" }),
  merchantName: text("merchant_name").notNull(),
  currency: text("currency").notNull(),
  codMinor: integer("cod_minor").notNull(),
  feesMinor: integer("fees_minor").notNull(),
  netMinor: integer("net_minor").notNull(),
  status: text("status").notNull().default("generated"),
  periodStart: ts("period_start"),
  periodEnd: ts("period_end"),
  createdAt: createdAt(),
}, (t) => [index("settlements_merchant_idx").on(t.merchantId, t.createdAt)]);

export const settlementItems = pgTable("settlement_items", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  settlementId: text("settlement_id").notNull().references(() => settlements.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "restrict" }),
  codMinor: integer("cod_minor").notNull(),
  feeMinor: integer("fee_minor").notNull(),
  netMinor: integer("net_minor").notNull(),
  createdAt: createdAt(),
}, (t) => [
  index("settlement_items_settlement_idx").on(t.settlementId),
  uniqueIndex("settlement_items_shipment_uq").on(t.shipmentId),
]);

export const subscriptions = pgTable("subscriptions", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(),
  status: text("status").notNull().default("trialing"),
  periodStart: ts("period_start"),
  periodEnd: ts("period_end"),
  gateway: text("gateway"),
  gatewayRef: text("gateway_ref"),
  createdAt: createdAt(),
}, (t) => [index("subscriptions_tenant_idx").on(t.tenantId)]);

export const invoices = pgTable("invoices", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  subscriptionId: text("subscription_id").references(() => subscriptions.id, { onDelete: "set null" }),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull().default("ILS"),
  status: text("status").notNull().default("open"),
  dueAt: ts("due_at"),
  paidAt: ts("paid_at"),
  gatewayRef: text("gateway_ref"),
  createdAt: createdAt(),
}, (t) => [index("invoices_tenant_idx").on(t.tenantId, t.status)]);

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull().default("ILS"),
  gateway: text("gateway"),
  gatewayRef: text("gateway_ref"),
  status: text("status").notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [index("payments_tenant_idx").on(t.tenantId, t.createdAt)]);

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").references(() => shipments.id, { onDelete: "cascade" }),
  channel: text("channel").notNull(),
  message: text("message").notNull(),
  createdAt: createdAt(),
}, (t) => [index("notifications_tenant_idx").on(t.tenantId, t.createdAt)]);

export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  record: text("record").notNull(),
  metadata: jsonb("metadata"),
  createdAt: createdAt(),
}, (t) => [index("audit_tenant_idx").on(t.tenantId, t.createdAt)]);

/** Offline-sync dedupe: one row per processed driver client event. */
export const clientEvents = pgTable("client_events", {
  clientEventId: text("client_event_id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").references(() => shipments.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  createdAt: createdAt(),
});

export const syncConflicts = pgTable("sync_conflicts", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  clientEventId: text("client_event_id").notNull(),
  detail: text("detail").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sync_conflicts_tenant_idx").on(t.tenantId, t.createdAt)]);

export const changeTimeRequests = pgTable("change_time_requests", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  shipmentId: text("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  note: text("note").notNull(),
  createdAt: createdAt(),
}, (t) => [index("change_time_tenant_idx").on(t.tenantId, t.createdAt)]);

/** Login sessions; only the SHA-256 hash of the bearer token is stored. */
export const authSessions = pgTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at"),
  createdAt: createdAt(),
});

/** AI knowledge search (requirements section 8, later). Embedding stays jsonb
 *  until pgvector is confirmed on the target project. */
export const knowledgeChunks = pgTable("knowledge_chunks", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  embedding: jsonb("embedding"),
  metadata: jsonb("metadata"),
  createdAt: createdAt(),
}, (t) => [index("knowledge_tenant_idx").on(t.tenantId)]);

/** Applied migration versions. Not a business table: no tenant, no RLS. */
export const schemaMigrations = pgTable("schema_migrations", {
  version: text("version").primaryKey(),
  appliedAt: ts("applied_at").notNull().defaultNow(),
});

export const BUSINESS_TABLES = [
  "tenants", "branches", "users", "memberships", "merchants", "api_keys",
  "webhooks", "webhook_deliveries", "zones", "price_rules", "shipments",
  "shipment_events", "proofs", "cash_collections", "driver_handovers",
  "settlements", "settlement_items", "subscriptions", "invoices", "payments",
  "notifications", "audit_log", "client_events", "sync_conflicts",
  "change_time_requests", "auth_sessions", "knowledge_chunks",
] as const;
