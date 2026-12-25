/**
 * TEST-ONLY fixture data. This is never imported by shipped code and never
 * seeded into a real install — a fresh Wasel starts empty with only the
 * env-bootstrapped platform admin. Tests build their own world here.
 */
import { randomBytes } from "crypto";
import { Currency, ServiceType, ShipmentStatus } from "@wasel/shared";
import { hashPassword, InternalShipment, uid } from "../domain";
import { InMemoryRepository } from "../repository";
import { DeliveryService } from "../service";
import { createEmptyState, defaultPriceRules, InMemoryState } from "../store";

export const TEST_PASSWORD = "test-password-1";
const PW_HASH = hashPassword(TEST_PASSWORD);

export function createFixtureState(): InMemoryState {
  const repo = createEmptyState();
  repo.tenants.set("t1", { id: "t1", name: "Wasel Express", plan: "pilot", branch: "Ramallah hub", maxAttempts: 3, brandingColor: "#141433" });
  repo.tenants.set("t2", { id: "t2", name: "Hebron Fast Delivery", plan: "starter", branch: "Hebron hub", maxAttempts: 3, brandingColor: "#ff6b4a" });
  const users: [string, string, string, string, string, string?][] = [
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
      role: role as never, merchantId, branch: repo.tenants.get(tenantId)!.branch,
      passwordHash: PW_HASH, active: true,
      ...(role === "driver" ? {
        phone: "+97059900000" + id.length, zone: tenantId === "t2" ? "Hebron" : "Ramallah",
        vehicle: "Kia Picanto", plate: "6-1234-56",
      } : {}),
    });
  }
  repo.merchants.set("m-souqly", { id: "m-souqly", tenantId: "t1", name: "Souqly", contact: "merchant@souqly.ps" });
  repo.merchants.set("m-toymarket", { id: "m-toymarket", tenantId: "t1", name: "ToyMarket", contact: "merchant@toymarket.ps" });
  repo.merchants.set("m-hebron-shop", { id: "m-hebron-shop", tenantId: "t2", name: "Hebron Shop", contact: "shop@example.ps" });
  repo.priceRules.push(...defaultPriceRules("t1"), ...defaultPriceRules("t2"));

  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  let seq = 10440;
  const add = (partial: Partial<InternalShipment> & { recipientName: string; status: ShipmentStatus }): InternalShipment => {
    seq += 1;
    if (seq === 10481) seq += 1;
    const s: InternalShipment = {
      id: uid("shp"), tenantId: "t1", merchantId: "m-souqly", merchantName: "Souqly",
      trackingNumber: `TRK-${seq}`, trackingToken: randomBytes(18).toString("hex"),
      recipientPhone: "+97059" + String(1000000 + seq), city: "Ramallah", area: "Al-Irsal",
      landmark: "near the pharmacy", notes: "", zone: "Ramallah", weightKg: 1.2,
      serviceType: "standard", deliveryFeeMinor: 1500, codMinor: 8500, currency: "ILS" as Currency,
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
      repo.proofs.push({ id: uid("prf"), tenantId: s.tenantId, shipmentId: s.id, type: "code", codeVerified: true, actorId: s.driverId ?? "u-yousef", createdAt: hoursAgo(3) });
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
  const omar = add({
    recipientName: "Omar S.", status: "out_for_delivery", city: "Ramallah", area: "Al-Irsal St",
    landmark: "near the pharmacy", zone: "Ramallah", codMinor: 8500, driverId: "u-yousef",
    driverName: "Yousef", stopOrder: 0, trackingNumber: "TRK-10481", proofCode: "4815",
  });
  omar.trackingToken = "fixture-omar-tracking-token";
  for (let k = 0; k < 7; k++) mk("out_for_delivery", k < 4 ? { driverId: "u-yousef", driverName: "Yousef" } : {});
  mk("failed_attempt", { recipientName: "Sami R.", city: "Bethlehem", area: "Manger St", zone: "Bethlehem", driverId: "u-yousef", driverName: "Yousef", attempts: 1 });
  mk("failed_attempt", { attempts: 2 }); mk("failed_attempt", { attempts: 1 });
  for (let k = 0; k < 6; k++) mk("created");
  for (let k = 0; k < 4; k++) mk("assigned");
  mk("picked_up"); mk("at_hub"); mk("at_hub");
  mk("returned", { attempts: 3 }); mk("cancelled");
  for (let k = 0; k < 4; k++)
    add({ recipientName: names[k]!, status: k === 0 ? "created" : "out_for_delivery", tenantId: "t2", merchantId: "m-hebron-shop", merchantName: "Hebron Shop", city: "Hebron", zone: "Hebron", driverId: "u-t2-driver", driverName: "Tariq" });
  repo.handovers.push(
    { id: uid("hov"), tenantId: "t1", driverId: "u-ahmad", driverName: "Ahmad", date: new Date().toISOString().slice(0, 10), currency: "ILS", expectedMinor: 124000, status: "pending", createdAt: hoursAgo(1) },
    { id: uid("hov"), tenantId: "t1", driverId: "u-yousef", driverName: "Yousef", date: new Date().toISOString().slice(0, 10), currency: "ILS", expectedMinor: 61000, status: "pending", createdAt: hoursAgo(0.5) },
  );
  return repo;
}

/** Service backed by the test fixture world. */
export function makeService(): DeliveryService {
  return new DeliveryService(new InMemoryRepository(createFixtureState()));
}
