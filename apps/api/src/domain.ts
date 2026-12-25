import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import {
  Currency, SessionUser, FAILURE_REASONS, FailureReason, MAX_ATTEMPTS_DEFAULT,
  Role, ServiceType, Shipment, ShipmentEvent, ShipmentStatus, TRANSITIONS,
} from "@wasel/shared";

export class DomainError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const err = (s: number, m: string) => new DomainError(s, m);
export const uid = (p: string) => `${p}_${randomBytes(8).toString("hex")}`;
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** Salted scrypt password hashing: scrypt$N$r$p$saltB64$hashB64.
 *  Legacy unsalted SHA-256 hashes (pre-2026-12-25 demo accounts) still
 *  verify so existing database users are not locked out; login rehashes. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${hash.toString("base64")}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  try {
    if (stored.startsWith("scrypt$")) {
      const [, n, r, p, saltB64, hashB64] = stored.split("$");
      // Cap work factors from the stored string so a tampered hash cannot
      // turn one login attempt into a CPU/memory denial of service.
      if (!(Number(n) >= 1024 && Number(n) <= 32768)
        || !(Number(r) >= 1 && Number(r) <= 16)
        || !(Number(p) >= 1 && Number(p) <= 4)) return false;
      const expected = Buffer.from(hashB64!, "base64");
      if (expected.length < 16 || expected.length > 128) return false;
      const actual = scryptSync(password, Buffer.from(saltB64!, "base64"),
        expected.length, { N: Number(n), r: Number(r), p: Number(p) });
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    }
    if (/^[0-9a-f]{64}$/.test(stored)) {
      const a = Buffer.from(sha256(password), "hex");
      const b = Buffer.from(stored, "hex");
      return timingSafeEqual(a, b);
    }
  } catch { return false; }
  return false;
}
export const isLegacyPasswordHash = (stored: string) => /^[0-9a-f]{64}$/.test(stored);
export const signPayload = (secret: string, body: string) =>
  "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

export interface Tenant { id: string; name: string; plan: string; branch: string; maxAttempts: number; brandingColor: string }
export interface Merchant { id: string; tenantId: string; name: string; contact: string }
export interface User extends SessionUser { passwordHash: string }
export interface PriceRule { id: string; tenantId: string; zone: string; serviceType: ServiceType; baseFeeMinor: number; perKgMinor: number; currency: Currency }
export interface CashCollection { id: string; tenantId: string; shipmentId: string; driverId: string; amountMinor: number; currency: Currency; expectedMinor: number; differenceMinor: number; handoverId?: string; createdAt: string }
export interface Handover { id: string; tenantId: string; driverId: string; driverName: string; date: string; currency: Currency; expectedMinor: number; receivedMinor?: number; differenceMinor?: number; status: "pending" | "approved" | "rejected"; approverName?: string; createdAt: string }
export interface Settlement { id: string; tenantId: string; merchantId: string; merchantName: string; currency: Currency; codMinor: number; feesMinor: number; netMinor: number; shipmentIds: string[]; status: "generated" | "paid"; createdAt: string }
export interface ApiKey { id: string; tenantId: string; merchantId: string; label: string; keyHash: string; prefix: string; createdAt: string; revoked: boolean }
export interface Webhook { id: string; tenantId: string; merchantId: string; url: string; secret: string; active: boolean }
export interface WebhookDelivery { id: string; tenantId: string; merchantId: string; url: string; event: string; status: "pending" | "delivered" | "failed"; httpStatus?: number; error?: string; attempts: number; createdAt: string }
export interface NotificationLog { id: string; tenantId: string; shipmentId: string; channel: "in_app" | "email_stub" | "push_stub"; message: string; createdAt: string }
export interface InternalShipment extends Shipment { proofCode: string; settled: boolean; idempotencyKey?: string }

export interface Proof { id: string; tenantId: string; shipmentId: string; type: "photo" | "signature" | "code"; filePath?: string; signatureData?: string; codeVerified?: boolean; actorId: string; createdAt: string }
export interface SyncConflict { id: string; tenantId: string; shipmentId: string; clientEventId: string; detail: string; createdAt: string }
export interface ChangeTimeRequest { id: string; tenantId: string; shipmentId: string; note: string; createdAt: string }
export interface AuditEntry { id: string; tenantId: string; actor: string; action: string; record: string; createdAt: string }

export const CURRENCIES: Currency[] = ["ILS", "JOD", "USD"];
export const SERVICE_TYPES: ServiceType[] = ["standard", "express", "same_day"];
export const ROLES: Role[] = ["platform_admin", "company_owner", "dispatcher", "accountant", "driver", "merchant"];
/** Integer minor units only: rejects floats, NaN, negatives and values
 *  beyond the Postgres integer columns that store money. */
export const isValidMinor = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 2_147_483_647;

/** Webhook targets must be public https URLs. Blocks SSRF to loopback,
 *  private, link-local (cloud metadata) and reserved IP literals, and
 *  URLs carrying credentials. Hostnames that resolve to private addresses
 *  (DNS rebinding) still need egress controls at deploy time. */
export function validateWebhookUrl(raw: string): string {
  let url: URL;
  try { url = new URL(raw); } catch { throw err(422, "Webhook URL is not a valid URL"); }
  if (url.protocol !== "https:")
    throw err(422, "Webhook URL must start with https://");
  if (url.username || url.password)
    throw err(422, "Webhook URL must not contain credentials");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")
    || host.endsWith(".internal"))
    throw err(422, "Webhook URL must be a public address");
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
      || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)))
      throw err(422, "Webhook URL must be a public address");
  }
  if (host.includes(":") && (host === "::1" || host.startsWith("fe8")
    || host.startsWith("fe9") || host.startsWith("fea") || host.startsWith("feb")
    || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("::ffff:")))
    throw err(422, "Webhook URL must be a public address");
  return url.toString();
}

export function calculateFee(rules: PriceRule[], tenantId: string, zone: string, serviceType: ServiceType, weightKg: number, currency: Currency): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0)
    throw err(422, "weightKg must be a positive number");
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
    if (input.signatureData && input.signatureData.length > 500_000)
      throw err(422, "Signature proof is too large");
    if (input.proofType === "photo" && !input.photoName)
      throw err(422, "Photo proof requires an uploaded photo");
    if (s.codMinor > 0 && !isValidMinor(input.collectedMinor))
      throw err(422, "COD shipment requires the collected amount in integer minor units");
    // Collected cash is booked against this shipment's currency; accepting
    // another currency would mix minor units of different value in the
    // collection difference, handover and settlement totals.
    if (input.collectedCurrency !== undefined && input.collectedCurrency !== s.currency)
      throw err(422, `Collected currency must match the shipment currency (${s.currency})`);
  }
}

/** Settlement math per currency: COD collected minus delivery fees. */
export function settlementTotals(shipments: InternalShipment[], currency: Currency) {
  const rows = shipments.filter((s) => s.currency === currency);
  const codMinor = rows.reduce((a, s) => a + (s.collectedMinor ?? 0), 0);
  const feesMinor = rows.reduce((a, s) => a + s.deliveryFeeMinor, 0);
  return { codMinor, feesMinor, netMinor: codMinor - feesMinor, shipmentIds: rows.map((s) => s.id) };
}

export function requireRole(user: SessionUser, roles: Role[]): void {
  if (user.role === "platform_admin") return;
  if (!roles.includes(user.role)) throw err(403, `Role ${user.role} cannot do this`);
}
export { err as domainErr };
