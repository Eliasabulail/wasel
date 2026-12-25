import { Currency, ServiceType, ShipmentEvent } from "@wasel/shared";
import {
  ApiKey, AuditEntry, CashCollection, ChangeTimeRequest, Handover,
  InternalShipment, Merchant, NotificationLog, PriceRule, Proof, Settlement,
  SyncConflict, Tenant, User, Webhook, WebhookDelivery, uid,
} from "./domain";

/** Raw in-memory state. Starts EMPTY: no demo tenants, users, merchants or
 *  shipments are seeded anywhere. The only account that can exist on a
 *  fresh install is the platform admin bootstrapped from the ADMIN_EMAIL /
 *  ADMIN_PASSWORD environment variables (see DeliveryService.bootstrapAdmin).
 *  In-memory mode loses everything on restart, including password changes;
 *  set DATABASE_URL (Postgres/Supabase) for persistence. */
export interface InMemoryState {
  tenants: Map<string, Tenant>; users: Map<string, User>; merchants: Map<string, Merchant>;
  shipments: Map<string, InternalShipment>; events: ShipmentEvent[];
  priceRules: PriceRule[]; collections: CashCollection[]; handovers: Handover[];
  settlements: Settlement[]; apiKeys: ApiKey[]; webhooks: Webhook[];
  webhookDeliveries: WebhookDelivery[]; notifications: NotificationLog[]; proofs: Proof[];
  tokens: Map<string, string>; processedClientEvents: Set<string>;
  syncConflicts: SyncConflict[]; changeTimeRequests: ChangeTimeRequest[]; audit: AuditEntry[];
}

export function createEmptyState(): InMemoryState {
  return {
    tenants: new Map(), users: new Map(), merchants: new Map(), shipments: new Map(),
    events: [], priceRules: [], collections: [], handovers: [], settlements: [],
    apiKeys: [], webhooks: [], webhookDeliveries: [], notifications: [], proofs: [],
    tokens: new Map(), processedClientEvents: new Set(), syncConflicts: [],
    changeTimeRequests: [], audit: [],
  };
}

/** The platform admin's home tenant. Users must belong to a tenant row
 *  (Postgres FK), so the admin lives here; it is not a delivery company and
 *  holds no shipments of its own. Real companies are created by the admin. */
export const PLATFORM_TENANT: Tenant = {
  id: "platform", name: "Wasel", plan: "platform", branch: "Platform",
  maxAttempts: 3, brandingColor: "#141433",
};

/** Starter delivery-fee rules created with each new company so shipments can
 *  be priced immediately. Editable configuration defaults, not demo data. */
export function defaultPriceRules(tenantId: string): PriceRule[] {
  const zones: [string, number][] = [
    ["Ramallah", 1500], ["Al-Tira", 1500], ["Bethlehem", 2500],
    ["Hebron", 3000], ["Nablus", 2500], ["Jerusalem area", 3500],
  ];
  const rules: PriceRule[] = [];
  for (const [zone, base] of zones)
    for (const [serviceType, mult] of [["standard", 1], ["express", 1.6], ["same_day", 2.2]] as [ServiceType, number][])
      for (const currency of ["ILS", "JOD", "USD"] as Currency[])
        rules.push({
          id: uid("pr"), tenantId, zone, serviceType, currency,
          baseFeeMinor: Math.round(base * mult * (currency === "JOD" ? 2 : currency === "USD" ? 0.28 : 1)),
          perKgMinor: Math.round(500 * mult * (currency === "JOD" ? 2 : currency === "USD" ? 0.28 : 1)),
        });
  return rules;
}
