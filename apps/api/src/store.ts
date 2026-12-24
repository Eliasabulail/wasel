import { randomBytes } from "crypto";
import { Currency, ServiceType, ShipmentStatus } from "@wasel/shared";
import {
  ApiKey, AuditEntry, CashCollection, ChangeTimeRequest, Handover,
  InternalShipment, Merchant, NotificationLog, PriceRule, Proof, Settlement,
  SyncConflict, Tenant, User, Webhook, WebhookDelivery, sha256, uid,
} from "./domain";

/** Raw in-memory state. Also the seed source for Postgres: on first boot
 *  against an empty database these exact rows are inserted (see db/migrate). */
export interface InMemoryState {
  tenants: Map<string, Tenant>; users: Map<string, User>; merchants: Map<string, Merchant>;
  shipments: Map<string, InternalShipment>; events: import("@wasel/shared").ShipmentEvent[];
  priceRules: PriceRule[]; collections: CashCollection[]; handovers: Handover[];
  settlements: Settlement[]; apiKeys: ApiKey[]; webhooks: Webhook[];
  webhookDeliveries: WebhookDelivery[]; notifications: NotificationLog[]; proofs: Proof[];
  tokens: Map<string, string>; processedClientEvents: Set<string>;
  syncConflicts: SyncConflict[]; changeTimeRequests: ChangeTimeRequest[]; audit: AuditEntry[];
}

const now = () => new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
export const DEMO_PASSWORD = "demo1234";

export function createSeedState(): InMemoryState {
  const repo: InMemoryState = {
    tenants: new Map(), users: new Map(), merchants: new Map(), shipments: new Map(),
    events: [], priceRules: [], collections: [], handovers: [], settlements: [],
    apiKeys: [], webhooks: [], webhookDeliveries: [], notifications: [], proofs: [],
    tokens: new Map(), processedClientEvents: new Set(), syncConflicts: [],
    changeTimeRequests: [], audit: [],
  };
  repo.tenants.set("t1", { id: "t1", name: "Wasel Express", plan: "pilot", branch: "Ramallah hub", maxAttempts: 3, brandingColor: "#141433" });
  repo.tenants.set("t2", { id: "t2", name: "Hebron Fast Delivery", plan: "starter", branch: "Hebron hub", maxAttempts: 3, brandingColor: "#ff6b4a" });
  const pw = sha256(DEMO_PASSWORD);
  const users: [string, string, string, string, string, string?, string?][] = [
    ["u-admin", "t1", "Platform Admin", "admin@wasel.ps", "platform_admin"],
    ["u-owner", "t1", "Layla Owner", "owner@wasel.ps", "company_owner"],
    ["u-dispatch", "t1", "Rana Dispatcher", "dispatch@wasel.ps", "dispatcher"],
    ["u-accountant", "t1", "Karim Accountant", "accounts@wasel.ps", "accountant"],
    ["u-yousef", "t1", "Yousef", "yousef@wasel.ps", "driver"],
    ["u-ahmad", "t1", "Ahmad", "ahmad@wasel.ps", "driver"],
    ["u-sami", "t1", "Sami R.", "sami@wasel.ps", "driver"],
    ["u-souqly", "t1", "Souqly Store", "merchant@souqly.ps", "merchant", "m-souqly"],
    ["u-toymarket", "t1", "ToyMarket Store", "merchant@toymarket.ps", "merchant", "m-toymarket"],
    ["u-t2-dispatch", "t2", "Hebron Dispatcher", "dispatch@hebronfast.ps", "dispatcher"],
    ["u-t2-driver", "t2", "Tariq", "tariq@hebronfast.ps", "driver"],
  ];
  for (const [id, tenantId, name, email, role, merchantId] of users) {
    repo.users.set(id, {
      id, tenantId, tenantName: repo.tenants.get(tenantId)!.name, name, email,
      role: role as never, merchantId, branch: repo.tenants.get(tenantId)!.branch, passwordHash: pw,
    });
  }
  repo.merchants.set("m-souqly", { id: "m-souqly", tenantId: "t1", name: "Souqly", contact: "merchant@souqly.ps" });
  repo.merchants.set("m-toymarket", { id: "m-toymarket", tenantId: "t1", name: "ToyMarket", contact: "merchant@toymarket.ps" });
  repo.merchants.set("m-hebron-shop", { id: "m-hebron-shop", tenantId: "t2", name: "Hebron Shop", contact: "shop@example.ps" });

  const zones: [string, number][] = [["Ramallah", 1500], ["Al-Tira", 1500], ["Bethlehem", 2500], ["Hebron", 3000], ["Nablus", 2500], ["Jerusalem area", 3500]];
  for (const tenantId of ["t1", "t2"])
    for (const [zone, base] of zones)
      for (const [serviceType, mult] of [["standard", 1], ["express", 1.6], ["same_day", 2.2]] as [ServiceType, number][])
        for (const currency of ["ILS", "JOD", "USD"] as Currency[])
          repo.priceRules.push({
            id: uid("pr"), tenantId, zone, serviceType, currency,
            baseFeeMinor: Math.round(base * mult * (currency === "JOD" ? 2 : currency === "USD" ? 0.28 : 1)),
            perKgMinor: Math.round(500 * mult * (currency === "JOD" ? 2 : currency === "USD" ? 0.28 : 1)),
          });

  let seq = 10440;
  const add = (partial: Partial<InternalShipment> & { recipientName: string; status: ShipmentStatus }): InternalShipment => {
    seq += 1;
    if (seq === 10481) seq += 1; // reserved for Omar S. below (unique tracking numbers)
    const s: InternalShipment = {
      id: uid("shp"), tenantId: "t1", merchantId: "m-souqly", merchantName: "Souqly",
      trackingNumber: `TRK-${seq}`, trackingToken: randomBytes(18).toString("hex"),
      recipientPhone: "+97059" + String(1000000 + seq), city: "Ramallah", area: "Al-Irsal",
      landmark: "near the pharmacy", notes: "", zone: "Ramallah", weightKg: 1.2,
      serviceType: "standard", deliveryFeeMinor: 1500, codMinor: 8500, currency: "ILS",
      attempts: 0, stopOrder: seq % 20, createdAt: hoursAgo(26), updatedAt: hoursAgo(2),
      version: 3, proofCode: String(1000 + (seq % 9000)), settled: false, ...partial,
    };
    repo.shipments.set(s.id, s);
    repo.events.push(
      { id: uid("ev"), tenantId: s.tenantId, shipmentId: s.id, from: null, to: "created", actorId: "u-dispatch", actorName: "Rana Dispatcher", createdAt: s.createdAt },
      { id: uid("ev"), tenantId: s.tenantId, shipmentId: s.id, from: "created", to: s.status, actorId: s.driverId ?? "u-dispatch", actorName: s.driverName ?? "Rana Dispatcher", createdAt: s.updatedAt },
    );
    if (s.status === "delivered" && s.codMinor > 0) {
      s.collectedMinor = s.codMinor; s.collectedCurrency = s.currency; s.proofType = "code";
      repo.proofs.push({
        id: uid("prf"), tenantId: s.tenantId, shipmentId: s.id, type: "code",
        codeVerified: true, actorId: s.driverId ?? "u-yousef", createdAt: hoursAgo(3),
      });
      repo.collections.push({
        id: uid("col"), tenantId: s.tenantId, shipmentId: s.id, driverId: s.driverId ?? "u-yousef",
        amountMinor: s.codMinor, currency: s.currency, expectedMinor: s.codMinor,
        differenceMinor: 0, createdAt: hoursAgo(3),
      });
    }
    return s;
  };

  const names = ["Omar S.", "Hala A.", "Nour K.", "Fadi M.", "Dana R.", "Samir H.", "Lina T.", "Rami J.", "Maya S.", "Khaled N.", "Sara A.", "Tamer B.", "Reem F.", "Bilal Q.", "Huda Z.", "Adel W.", "Jana P.", "Wisam D.", "Rana E.", "Iyad G."];
  const cities: [string, string, string][] = [
    ["Ramallah", "Al-Irsal", "Ramallah"], ["Al-Tira", "Main street", "Al-Tira"],
    ["Bethlehem", "Manger St", "Bethlehem"], ["Hebron", "Ein Sara", "Hebron"], ["Nablus", "Rafidia", "Nablus"],
  ];
  const drivers: [string, string][] = [["u-yousef", "Yousef"], ["u-ahmad", "Ahmad"], ["u-sami", "Sami R."]];
  let i = 0;
  const mk = (status: ShipmentStatus, extra: Partial<InternalShipment> = {}) => {
    const [city, area, zone] = cities[i % cities.length]!;
    const [driverId, driverName] = drivers[i % drivers.length]!;
    const merchant = i % 3 === 2 ? { merchantId: "m-toymarket", merchantName: "ToyMarket" } : {};
    const s = add({
      recipientName: names[i % names.length]!, status, city, area, zone, ...merchant,
      codMinor: [8500, 12000, 4500, 19900, 0, 6700][i % 6]!,
      deliveryFeeMinor: zone === "Ramallah" || zone === "Al-Tira" ? 1500 : 2500,
      ...(status === "created" ? {} : { driverId, driverName }),
      ...extra,
    });
    i += 1; return s;
  };
  for (let k = 0; k < 18; k++) mk("delivered");
  // Signature driver screen: Omar S., COD 85, out for delivery with Yousef.
  const omar = add({
    recipientName: "Omar S.", status: "out_for_delivery", city: "Ramallah", area: "Al-Irsal St",
    landmark: "near the pharmacy", zone: "Ramallah", codMinor: 8500, driverId: "u-yousef",
    driverName: "Yousef", stopOrder: 0, trackingNumber: "TRK-10481", proofCode: "4815",
  });
  omar.trackingToken = "demo-omar-tracking-token";
  for (let k = 0; k < 7; k++) mk("out_for_delivery", k < 4 ? { driverId: "u-yousef", driverName: "Yousef" } : {});
  mk("failed_attempt", { recipientName: "Sami R.", city: "Bethlehem", area: "Manger St", zone: "Bethlehem", driverId: "u-yousef", driverName: "Yousef", attempts: 1 });
  mk("failed_attempt", { attempts: 2 }); mk("failed_attempt", { attempts: 1 });
  for (let k = 0; k < 6; k++) mk("created");
  for (let k = 0; k < 4; k++) mk("assigned");
  mk("picked_up"); mk("at_hub"); mk("at_hub");
  mk("returned", { attempts: 3 }); mk("cancelled");
  // Second tenant rows (isolation tests + admin view).
  for (let k = 0; k < 4; k++)
    add({ recipientName: names[k]!, status: k === 0 ? "created" : "out_for_delivery", tenantId: "t2", merchantId: "m-hebron-shop", merchantName: "Hebron Shop", city: "Hebron", zone: "Hebron", driverId: "u-t2-driver", driverName: "Tariq" });

  repo.handovers.push(
    { id: uid("hov"), tenantId: "t1", driverId: "u-ahmad", driverName: "Ahmad", date: now().slice(0, 10), currency: "ILS", expectedMinor: 124000, status: "pending", createdAt: hoursAgo(1) },
    { id: uid("hov"), tenantId: "t1", driverId: "u-yousef", driverName: "Yousef", date: now().slice(0, 10), currency: "ILS", expectedMinor: 61000, status: "pending", createdAt: hoursAgo(0.5) },
  );
  repo.notifications.push({ id: uid("ntf"), tenantId: "t1", shipmentId: omar.id, channel: "in_app", message: "TRK-10481 is out for delivery. Have ₪ 85 ready (cash on delivery).", createdAt: hoursAgo(1) });
  return repo;
}
