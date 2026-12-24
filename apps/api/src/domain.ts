import { createHash, createHmac, randomBytes } from "crypto";
import {
  Currency, DemoUser, FAILURE_REASONS, FailureReason, MAX_ATTEMPTS_DEFAULT,
  Role, ServiceType, Shipment, ShipmentEvent, ShipmentStatus, TRANSITIONS,
} from "@wasel/shared";

export class DomainError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const err = (s: number, m: string) => new DomainError(s, m);
export const uid = (p: string) => `${p}_${randomBytes(8).toString("hex")}`;
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const signPayload = (secret: string, body: string) =>
  "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

export interface Tenant { id: string; name: string; plan: string; branch: string; maxAttempts: number; brandingColor: string }
export interface Merchant { id: string; tenantId: string; name: string; contact: string }
export interface User extends DemoUser { passwordHash: string }
export interface PriceRule { id: string; tenantId: string; zone: string; serviceType: ServiceType; baseFeeMinor: number; perKgMinor: number; currency: Currency }
export interface CashCollection { id: string; tenantId: string; shipmentId: string; driverId: string; amountMinor: number; currency: Currency; expectedMinor: number; differenceMinor: number; handoverId?: string; createdAt: string }
export interface Handover { id: string; tenantId: string; driverId: string; driverName: string; date: string; currency: Currency; expectedMinor: number; receivedMinor?: number; differenceMinor?: number; status: "pending" | "approved" | "rejected"; approverName?: string; createdAt: string }
export interface Settlement { id: string; tenantId: string; merchantId: string; merchantName: string; currency: Currency; codMinor: number; feesMinor: number; netMinor: number; shipmentIds: string[]; status: "generated" | "paid"; createdAt: string }
export interface ApiKey { id: string; tenantId: string; merchantId: string; label: string; keyHash: string; prefix: string; createdAt: string; revoked: boolean }
export interface Webhook { id: string; tenantId: string; merchantId: string; url: string; secret: string; active: boolean }
export interface WebhookDelivery { id: string; tenantId: string; merchantId: string; url: string; event: string; status: "pending" | "delivered" | "failed"; httpStatus?: number; error?: string; attempts: number; createdAt: string }
export interface NotificationLog { id: string; tenantId: string; shipmentId: string; channel: "in_app" | "email_stub" | "push_stub"; message: string; createdAt: string }
export interface InternalShipment extends Shipment { proofCode: string; settled: boolean; idempotencyKey?: string }

/** Repository interface: swap InMemoryRepository for a Supabase/Postgres
 *  implementation (Drizzle) without touching controllers or domain logic.
 *  Every record carries tenantId; the service layer filters by it always. */
export interface Repository {
  tenants: Map<string, Tenant>; users: Map<string, User>; merchants: Map<string, Merchant>;
  shipments: Map<string, InternalShipment>; events: ShipmentEvent[];
  priceRules: PriceRule[]; collections: CashCollection[]; handovers: Handover[];
  settlements: Settlement[]; apiKeys: ApiKey[]; webhooks: Webhook[];
  webhookDeliveries: WebhookDelivery[]; notifications: NotificationLog[];
  tokens: Map<string, string>; processedClientEvents: Set<string>;
  syncConflicts: { id: string; tenantId: string; shipmentId: string; clientEventId: string; detail: string; createdAt: string }[];
  changeTimeRequests: { id: string; tenantId: string; shipmentId: string; note: string; createdAt: string }[];
  audit: { id: string; tenantId: string; actor: string; action: string; record: string; createdAt: string }[];
}

export function calculateFee(rules: PriceRule[], tenantId: string, zone: string, serviceType: ServiceType, weightKg: number, currency: Currency): number {
  const rule = rules.find((r) => r.tenantId === tenantId && r.zone === zone && r.serviceType === serviceType && r.currency === currency)
    ?? rules.find((r) => r.tenantId === tenantId && r.zone === zone && r.serviceType === "standard" && r.currency === currency);
  if (!rule) throw err(422, `No price rule for zone ${zone} / ${serviceType} / ${currency}`);
  const extraKg = Math.max(0, Math.ceil(weightKg) - 2);
  return rule.baseFeeMinor + extraKg * rule.perKgMinor;
}

export interface TransitionInput {
  to: ShipmentStatus; reason?: string; failureReason?: FailureReason;
  proofType?: "photo" | "signature" | "code"; proofCode?: string; signatureData?: string; photoName?: string;
  collectedMinor?: number; collectedCurrency?: Currency; clientEventId?: string;
}

/** Pure validation of one lifecycle transition. Throws DomainError. */
export function validateTransition(s: InternalShipment, input: TransitionInput, maxAttempts = MAX_ATTEMPTS_DEFAULT): void {
  if (!TRANSITIONS[s.status].includes(input.to))
    throw err(422, `Invalid transition ${s.status} -> ${input.to}`);
  if (input.to === "failed_attempt") {
    if (!input.failureReason || !FAILURE_REASONS.includes(input.failureReason))
      throw err(422, "failed_attempt requires a failure reason");
  }
  if (input.to === "out_for_delivery" && s.status === "failed_attempt" && s.attempts >= maxAttempts)
    throw err(422, `Maximum ${maxAttempts} attempts reached; return the parcel instead`);
  if (input.to === "delivered") {
    if (!input.proofType) throw err(422, "delivered requires proof (photo, signature or one-time code)");
    if (input.proofType === "code" && input.proofCode !== s.proofCode)
      throw err(422, "One-time delivery code does not match");
    if (input.proofType === "signature" && (!input.signatureData || input.signatureData.length < 100))
      throw err(422, "Signature proof is empty");
    if (input.proofType === "photo" && !input.photoName)
      throw err(422, "Photo proof requires an uploaded photo");
    if (s.codMinor > 0 && (input.collectedMinor === undefined || input.collectedMinor < 0))
      throw err(422, "COD shipment requires the collected amount");
  }
}

/** Settlement math per currency: COD collected minus delivery fees. */
export function settlementTotals(shipments: InternalShipment[], currency: Currency) {
  const rows = shipments.filter((s) => s.currency === currency);
  const codMinor = rows.reduce((a, s) => a + (s.collectedMinor ?? 0), 0);
  const feesMinor = rows.reduce((a, s) => a + s.deliveryFeeMinor, 0);
  return { codMinor, feesMinor, netMinor: codMinor - feesMinor, shipmentIds: rows.map((s) => s.id) };
}

export function requireRole(user: DemoUser, roles: Role[]): void {
  if (user.role === "platform_admin") return;
  if (!roles.includes(user.role)) throw err(403, `Role ${user.role} cannot do this`);
}
export { err as domainErr };
