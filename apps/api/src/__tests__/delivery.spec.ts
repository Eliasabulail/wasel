import { describe, expect, it } from "vitest";
import { formatMoney, toMinor } from "@wasel/shared";
import { calculateFee, settlementTotals, signPayload, validateTransition } from "../domain";
import { DeliveryService } from "../service";

function login(svc: DeliveryService, email: string) {
  const { token } = svc.login(email, "demo1234");
  return svc.authenticate(token);
}
const base = { recipientName: "Test Person", recipientPhone: "+970599999999", city: "Ramallah", codMinor: 8500 };

describe("money", () => {
  it("JOD uses 3 decimals, ILS/USD 2", () => {
    expect(toMinor(1.234, "JOD")).toBe(1234);
    expect(toMinor(85, "ILS")).toBe(8500);
    expect(formatMoney(8500, "ILS")).toContain("85");
    expect(formatMoney(1234, "JOD")).toContain("1.234");
  });
});

describe("state machine", () => {
  it("rejects invalid transitions", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const s = svc.createShipment(d, base);
    expect(() => svc.transition(d, s.id, { to: "delivered", proofType: "code", proofCode: "x", collectedMinor: 8500 })).toThrow(/Invalid transition/);
    expect(() => svc.transition(d, s.id, { to: "picked_up" })).toThrow(/Invalid transition/);
  });
  it("full lifecycle with proof + COD, events appended", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const s = svc.createShipment(d, base);
    svc.assign(d, [s.id], "u-yousef");
    const y = login(svc, "yousef@wasel.ps");
    svc.transition(y, s.id, { to: "picked_up" });
    svc.transition(y, s.id, { to: "out_for_delivery" });
    expect(() => svc.transition(y, s.id, { to: "delivered", collectedMinor: 8500 })).toThrow(/proof/);
    expect(() => svc.transition(y, s.id, { to: "delivered", proofType: "code", proofCode: "0000", collectedMinor: 8500 })).toThrow(/code/);
    expect(() => svc.transition(y, s.id, { to: "delivered", proofType: "signature", signatureData: "x".repeat(200) })).toThrow(/collected/);
    const code = svc.shipmentDetail(d, s.id).proofCode!;
    const done = svc.transition(y, s.id, { to: "delivered", proofType: "code", proofCode: code, collectedMinor: 8000 });
    expect(done.status).toBe("delivered");
    const detail = svc.shipmentDetail(d, s.id);
    expect(detail.events.length).toBeGreaterThanOrEqual(5);
    const col = svc.repo.collections.find((c) => c.shipmentId === s.id)!;
    expect(col.differenceMinor).toBe(-500);
  });
  it("failed attempt needs reason and caps at 3 attempts", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const s = svc.createShipment(d, { ...base, codMinor: 0 });
    svc.assign(d, [s.id], "u-yousef");
    const y = login(svc, "yousef@wasel.ps");
    svc.transition(y, s.id, { to: "picked_up" });
    svc.transition(y, s.id, { to: "out_for_delivery" });
    expect(() => svc.transition(y, s.id, { to: "failed_attempt" })).toThrow(/reason/);
    for (let i = 0; i < 3; i++) {
      svc.transition(y, s.id, { to: "failed_attempt", failureReason: "no_answer" });
      if (i < 2) svc.transition(y, s.id, { to: "out_for_delivery" });
    }
    expect(() => svc.transition(y, s.id, { to: "out_for_delivery" })).toThrow(/Maximum 3/);
    expect(svc.transition(y, s.id, { to: "return_in_transit" }).status).toBe("return_in_transit");
    expect(svc.transition(y, s.id, { to: "returned" }).status).toBe("returned");
  });
  it("validateTransition is pure and strict", () => {
    const svc = new DeliveryService();
    const any = [...svc.repo.shipments.values()][0]!;
    expect(() => validateTransition({ ...any, status: "delivered" }, { to: "created" })).toThrow();
  });
});

describe("tenant isolation", () => {
  it("cross-tenant shipment is invisible and untouchable", () => {
    const svc = new DeliveryService();
    const t1 = login(svc, "dispatch@wasel.ps");
    const t2 = login(svc, "dispatch@hebronfast.ps");
    const t2Shipment = svc.listShipments(t2, {}).items[0]!;
    expect(svc.listShipments(t1, {}).items.some((s) => s.id === t2Shipment.id)).toBe(false);
    expect(() => svc.shipmentDetail(t1, t2Shipment.id)).toThrow(/not found/);
    expect(() => svc.transition(t1, t2Shipment.id, { to: "cancelled" })).toThrow(/not found/);
    expect(() => svc.assign(t1, [t2Shipment.id], "u-yousef")).not.toThrow();
    expect(svc.assign(t1, [t2Shipment.id], "u-yousef").results[0]!.ok).toBe(false);
  });
  it("merchant sees only own shipments; driver only assigned", () => {
    const svc = new DeliveryService();
    const souqly = login(svc, "merchant@souqly.ps");
    expect(svc.listShipments(souqly, { limit: "100" }).items.every((s) => s.merchantId === "m-souqly")).toBe(true);
    const yousef = login(svc, "yousef@wasel.ps");
    expect(svc.listShipments(yousef, { limit: "100" }).items.every((s) => s.driverId === "u-yousef")).toBe(true);
    expect(() => svc.board(souqly)).toThrow(/cannot/);
  });
});

describe("pricing, idempotency, CSV", () => {
  it("fee from zone + service + weight", () => {
    const svc = new DeliveryService();
    expect(calculateFee(svc.repo.priceRules, "t1", "Ramallah", "standard", 1, "ILS")).toBe(1500);
    expect(calculateFee(svc.repo.priceRules, "t1", "Ramallah", "standard", 4.2, "ILS")).toBe(1500 + 3 * 500);
    expect(calculateFee(svc.repo.priceRules, "t1", "Hebron", "express", 1, "ILS")).toBe(4800);
  });
  it("idempotency key replays instead of duplicating", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const a = svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    const b = svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    expect(b.id).toBe(a.id);
  });
  it("CSV import creates rows and reports bad rows", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const r = svc.importCsv(d, "recipientName,recipientPhone,city,codMinor\nA Person,+970591111111,Ramallah,5000\n,+970592222222,Hebron,1000");
    expect(r.created.length).toBe(1);
    expect(r.errors.length).toBe(1);
  });
});

describe("COD handover + settlement math", () => {
  it("handover expected equals unhanded collections; approval records difference", () => {
    const svc = new DeliveryService();
    const y = login(svc, "yousef@wasel.ps");
    const expected = svc.repo.collections.filter((c) => c.driverId === "u-yousef" && c.currency === "ILS" && !c.handoverId)
      .reduce((a, c) => a + c.amountMinor, 0);
    const h = svc.createHandover(y, "u-yousef", "ILS");
    expect(h.expectedMinor).toBe(expected);
    const acc = login(svc, "accounts@wasel.ps");
    const approved = svc.approveHandover(acc, h.id, expected - 1000);
    expect(approved.differenceMinor).toBe(-1000);
    expect(() => svc.approveHandover(acc, h.id, expected)).toThrow(/already/);
  });
  it("settlement = COD minus fees, per currency, marks settled", () => {
    const svc = new DeliveryService();
    const acc = login(svc, "accounts@wasel.ps");
    const rows = [...svc.repo.shipments.values()].filter((s) => s.merchantId === "m-souqly" && s.status === "delivered" && !s.settled);
    const expectTotals = settlementTotals(rows, "ILS");
    const st = svc.createSettlement(acc, "m-souqly", "ILS");
    expect(st.netMinor).toBe(expectTotals.codMinor - expectTotals.feesMinor);
    expect(() => svc.createSettlement(acc, "m-souqly", "ILS")).toThrow(/No unsettled/);
  });
});

describe("offline sync", () => {
  it("dedupes by client event id and flags version conflicts", () => {
    const svc = new DeliveryService();
    const d = login(svc, "dispatch@wasel.ps");
    const s = svc.createShipment(d, { ...base, codMinor: 0 });
    svc.assign(d, [s.id], "u-yousef");
    const y = login(svc, "yousef@wasel.ps");
    const version = svc.shipmentDetail(y, s.id).version;
    const action = { clientEventId: "evt-1", shipmentId: s.id, to: "picked_up" as const, baseVersion: version };
    expect(svc.sync(y, [action]).results[0]!.status).toBe("applied");
    expect(svc.sync(y, [action]).results[0]!.status).toBe("duplicate");
    const stale = svc.sync(y, [{ clientEventId: "evt-2", shipmentId: s.id, to: "out_for_delivery", baseVersion: version }]);
    expect(stale.results[0]!.status).toBe("conflict");
    expect(svc.repo.syncConflicts.length).toBe(1);
    expect(svc.shipmentDetail(y, s.id).status).toBe("picked_up");
  });
});

describe("integrations + tracking", () => {
  it("api key shown once, hashed at rest, authenticates as merchant", () => {
    const svc = new DeliveryService();
    const m = login(svc, "merchant@souqly.ps");
    const { apiKey } = svc.createApiKey(m, "store");
    expect(svc.repo.apiKeys[0]!.keyHash).not.toContain(apiKey);
    const viaKey = svc.authenticate(undefined, apiKey);
    expect(viaKey.merchantId).toBe("m-souqly");
    const created = svc.createShipment(viaKey, { ...base, externalOrderId: "SOUQ-99" });
    expect(created.merchantId).toBe("m-souqly");
  });
  it("webhook signature is HMAC-SHA256", () => {
    expect(signPayload("secret", "body")).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
  it("public tracking hides phone/address, shows COD + code when out", () => {
    const svc = new DeliveryService();
    const t = svc.publicTrack("demo-omar-tracking-token");
    expect(t.trackingNumber).toBe("TRK-10481");
    expect(t.codMinor).toBe(8500);
    expect(t).not.toHaveProperty("recipientPhone");
    expect(JSON.stringify(t)).not.toContain("pharmacy");
    expect(t.deliveryCode).toBe("4815");
  });
});
