export type Currency = "ILS" | "JOD" | "USD";
export type Role = "platform_admin" | "company_owner" | "dispatcher" | "accountant" | "driver" | "merchant";
export type ShipmentStatus =
  | "created" | "assigned" | "picked_up" | "at_hub" | "out_for_delivery"
  | "delivered" | "failed_attempt" | "return_in_transit" | "returned" | "cancelled";
export type FailureReason = "no_answer" | "refused" | "wrong_address" | "postponed" | "other";
export type ServiceType = "standard" | "express" | "same_day";

export const CURRENCY_DECIMALS: Record<Currency, number> = { ILS: 2, USD: 2, JOD: 3 };
export const CURRENCY_SYMBOL: Record<Currency, string> = { ILS: "₪", USD: "$", JOD: "د.أ" };

/** Money is always integer minor units. Never sum across currencies. */
export function formatMoney(minor: number, currency: Currency, locale = "en"): string {
  const d = CURRENCY_DECIMALS[currency];
  const major = minor / 10 ** d;
  const num = major.toLocaleString(locale === "ar" ? "ar-PS" : "en-US", {
    minimumFractionDigits: major % 1 === 0 ? 0 : d,
    maximumFractionDigits: d,
  });
  return `${CURRENCY_SYMBOL[currency]} ${num}`;
}
export function toMinor(major: number, currency: Currency): number {
  return Math.round(major * 10 ** CURRENCY_DECIMALS[currency]);
}

/** Allowed lifecycle transitions (requirements section 4). Server enforces these. */
export const TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  created: ["assigned", "cancelled"],
  assigned: ["picked_up", "cancelled", "created"],
  picked_up: ["at_hub", "out_for_delivery"],
  at_hub: ["out_for_delivery", "return_in_transit"],
  out_for_delivery: ["delivered", "failed_attempt"],
  failed_attempt: ["out_for_delivery", "return_in_transit"],
  return_in_transit: ["returned"],
  delivered: [],
  returned: [],
  cancelled: [],
};
export const FAILURE_REASONS: FailureReason[] = ["no_answer", "refused", "wrong_address", "postponed", "other"];
export const MAX_ATTEMPTS_DEFAULT = 3;

export interface Shipment {
  id: string; tenantId: string; merchantId: string; merchantName: string;
  trackingNumber: string; trackingToken: string; externalOrderId?: string;
  recipientName: string; recipientPhone: string; city: string; area: string;
  landmark: string; notes: string; lat?: number; lng?: number;
  zone: string; weightKg: number; serviceType: ServiceType;
  status: ShipmentStatus; driverId?: string; driverName?: string;
  deliveryFeeMinor: number; codMinor: number; currency: Currency;
  attempts: number; proofType?: "photo" | "signature" | "code";
  collectedMinor?: number; collectedCurrency?: Currency;
  stopOrder: number; createdAt: string; updatedAt: string; version: number;
}
export interface ShipmentEvent {
  id: string; tenantId: string; shipmentId: string;
  from: ShipmentStatus | null; to: ShipmentStatus;
  actorId: string; actorName: string; reason?: string;
  clientEventId?: string; createdAt: string;
}
export interface SessionUser {
  id: string; tenantId: string; tenantName: string; name: string;
  email: string; role: Role; merchantId?: string; branch?: string;
  /** Driver profile (also usable for other staff). active=false blocks
   *  login and new assignments. Undefined active means active (legacy). */
  phone?: string; zone?: string; vehicle?: string; plate?: string;
  active?: boolean; lastActivityAt?: string;
}
