import { describe, expect, it } from "vitest";
import { formatMoney, toMinor } from "@wasel/shared";
import { calculateFee, settlementTotals, signPayload, validateTransition } from "../domain";
import { DeliveryService } from "../service";
import { PLATFORM } from "../repository";

async function login(svc: DeliveryService, email: string) {
  const { token } = await svc.login(email, "demo1234");
  return await svc.authenticate(token);
}
const base = { recipientName: "Test Person", recipientPhone: "+970599999999", city: "Ramallah", codMinor: 8500 };

describe("money", () => {
  it("JOD uses 3 decimals, ILS/USD 2", async () => {
    expect(toMinor(1.234, "JOD")).toBe(1234);
    expect(toMinor(85, "ILS")).toBe(8500);
    expect(formatMoney(8500, "ILS")).toContain("85");
    expect(formatMoney(1234, "JOD")).toContain("1.234");
  });
});

describe("state machine", () => {
  it("rejects invalid transitions", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, base);
    await expect(svc.transition(d, s.id, { to: "delivered", proofType: "code", proofCode: "x", collectedMinor: 8500 })).rejects.toThrow(/Invalid transition/);
    await expect(svc.transition(d, s.id, { to: "picked_up" })).rejects.toThrow(/Invalid transition/);
  });
  it("full lifecycle with proof + COD, events appended", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, base);
    await svc.assign(d, [s.id], "u-yousef");
    const y = await login(svc, "yousef@wasel.ps");
    await svc.transition(y, s.id, { to: "picked_up" });
    await svc.transition(y, s.id, { to: "out_for_delivery" });
    await expect(svc.transition(y, s.id, { to: "delivered", collectedMinor: 8500 })).rejects.toThrow(/proof/);
    await expect(svc.transition(y, s.id, { to: "delivered", proofType: "code", proofCode: "0000", collectedMinor: 8500 })).rejects.toThrow(/code/);
    await expect(svc.transition(y, s.id, { to: "delivered", proofType: "signature", signatureData: "x".repeat(200) })).rejects.toThrow(/collected/);
    const code = (await svc.shipmentDetail(d, s.id)).proofCode!;
    const done = await svc.transition(y, s.id, { to: "delivered", proofType: "code", proofCode: code, collectedMinor: 8000 });
    expect(done.status).toBe("delivered");
    const detail = await svc.shipmentDetail(d, s.id);
    expect(detail.events.length).toBeGreaterThanOrEqual(5);
    const col = (await svc.repo.listCollections(PLATFORM)).find((c) => c.shipmentId === s.id)!;
    expect(col.differenceMinor).toBe(-500);
  });
  it("failed attempt needs reason and caps at 3 attempts", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, { ...base, codMinor: 0 });
    await svc.assign(d, [s.id], "u-yousef");
    const y = await login(svc, "yousef@wasel.ps");
    await svc.transition(y, s.id, { to: "picked_up" });
    await svc.transition(y, s.id, { to: "out_for_delivery" });
    await expect(svc.transition(y, s.id, { to: "failed_attempt" })).rejects.toThrow(/reason/);
    for (let i = 0; i < 3; i++) {
      await svc.transition(y, s.id, { to: "failed_attempt", failureReason: "no_answer" });
      if (i < 2) await svc.transition(y, s.id, { to: "out_for_delivery" });
    }
    await expect(svc.transition(y, s.id, { to: "out_for_delivery" })).rejects.toThrow(/Maximum 3/);
    expect((await svc.transition(y, s.id, { to: "return_in_transit" })).status).toBe("return_in_transit");
    expect((await svc.transition(y, s.id, { to: "returned" })).status).toBe("returned");
  });
  it("validateTransition is pure and strict", async () => {
    const svc = new DeliveryService();
    const any = (await svc.repo.listShipments(PLATFORM))[0]!;
    expect(() => validateTransition({ ...any, status: "delivered" }, { to: "created" })).toThrow();
  });
});

describe("tenant isolation", () => {
  it("cross-tenant shipment is invisible and untouchable", async () => {
    const svc = new DeliveryService();
    const t1 = await login(svc, "dispatch@wasel.ps");
    const t2 = await login(svc, "dispatch@hebronfast.ps");
    const t2Shipment = (await svc.listShipments(t2, {})).items[0]!;
    expect((await svc.listShipments(t1, {})).items.some((s) => s.id === t2Shipment.id)).toBe(false);
    await expect(svc.shipmentDetail(t1, t2Shipment.id)).rejects.toThrow(/not found/);
    await expect(svc.transition(t1, t2Shipment.id, { to: "cancelled" })).rejects.toThrow(/not found/);
    await expect(svc.assign(t1, [t2Shipment.id], "u-yousef")).resolves.not.toThrow();
    expect((await svc.assign(t1, [t2Shipment.id], "u-yousef")).results[0]!.ok).toBe(false);
  });
  it("merchant sees only own shipments; driver only assigned", async () => {
    const svc = new DeliveryService();
    const souqly = await login(svc, "merchant@souqly.ps");
    expect((await svc.listShipments(souqly, { limit: "100" })).items.every((s) => s.merchantId === "m-souqly")).toBe(true);
    const yousef = await login(svc, "yousef@wasel.ps");
    expect((await svc.listShipments(yousef, { limit: "100" })).items.every((s) => s.driverId === "u-yousef")).toBe(true);
    await expect(svc.board(souqly)).rejects.toThrow(/cannot/);
  });
});

describe("pricing, idempotency, CSV", () => {
  it("fee from zone + service + weight", async () => {
    const svc = new DeliveryService();
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Ramallah", "standard", 1, "ILS")).toBe(1500);
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Ramallah", "standard", 4.2, "ILS")).toBe(1500 + 3 * 500);
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Hebron", "express", 1, "ILS")).toBe(4800);
  });
  it("idempotency key replays instead of duplicating", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const a = await svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    const b = await svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    expect(b.id).toBe(a.id);
  });
  it("CSV import creates rows and reports bad rows", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const r = await svc.importCsv(d, "recipientName,recipientPhone,city,codMinor\nA Person,+970591111111,Ramallah,5000\n,+970592222222,Hebron,1000");
    expect(r.created.length).toBe(1);
    expect(r.errors.length).toBe(1);
  });
});

describe("COD handover + settlement math", () => {
  it("handover expected equals unhanded collections; approval records difference", async () => {
    const svc = new DeliveryService();
    const y = await login(svc, "yousef@wasel.ps");
    const expected = (await svc.repo.listCollections(PLATFORM)).filter((c) => c.driverId === "u-yousef" && c.currency === "ILS" && !c.handoverId)
      .reduce((a, c) => a + c.amountMinor, 0);
    const h = await svc.createHandover(y, "u-yousef", "ILS");
    expect(h.expectedMinor).toBe(expected);
    const acc = await login(svc, "accounts@wasel.ps");
    const approved = await svc.approveHandover(acc, h.id, expected - 1000);
    expect(approved.differenceMinor).toBe(-1000);
    await expect(svc.approveHandover(acc, h.id, expected)).rejects.toThrow(/already/);
  });
  it("settlement = COD minus fees, per currency, marks settled", async () => {
    const svc = new DeliveryService();
    const acc = await login(svc, "accounts@wasel.ps");
    const rows = (await svc.repo.listShipments(PLATFORM)).filter((s) => s.merchantId === "m-souqly" && s.status === "delivered" && !s.settled);
    const expectTotals = settlementTotals(rows, "ILS");
    const st = await svc.createSettlement(acc, "m-souqly", "ILS");
    expect(st.netMinor).toBe(expectTotals.codMinor - expectTotals.feesMinor);
    await expect(svc.createSettlement(acc, "m-souqly", "ILS")).rejects.toThrow(/No unsettled/);
  });
});

describe("offline sync", () => {
  it("dedupes by client event id and flags version conflicts", async () => {
    const svc = new DeliveryService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, { ...base, codMinor: 0 });
    await svc.assign(d, [s.id], "u-yousef");
    const y = await login(svc, "yousef@wasel.ps");
    const version = (await svc.shipmentDetail(y, s.id)).version;
    const action = { clientEventId: "evt-1", shipmentId: s.id, to: "picked_up" as const, baseVersion: version };
    expect((await svc.sync(y, [action])).results[0]!.status).toBe("applied");
    expect((await svc.sync(y, [action])).results[0]!.status).toBe("duplicate");
    const stale = await svc.sync(y, [{ clientEventId: "evt-2", shipmentId: s.id, to: "out_for_delivery", baseVersion: version }]);
    expect(stale.results[0]!.status).toBe("conflict");
    expect((await svc.repo.listSyncConflicts(PLATFORM)).length).toBe(1);
    expect((await svc.shipmentDetail(y, s.id)).status).toBe("picked_up");
  });
});

describe("integrations + tracking", () => {
  it("api key shown once, hashed at rest, authenticates as merchant", async () => {
    const svc = new DeliveryService();
    const m = await login(svc, "merchant@souqly.ps");
    const { apiKey } = await svc.createApiKey(m, "store");
    expect((await svc.repo.listApiKeys(PLATFORM))[0]!.keyHash).not.toContain(apiKey);
    const viaKey = await svc.authenticate(undefined, apiKey);
    expect(viaKey.merchantId).toBe("m-souqly");
    const created = await svc.createShipment(viaKey, { ...base, externalOrderId: "SOUQ-99" });
    expect(created.merchantId).toBe("m-souqly");
  });
  it("webhook signature is HMAC-SHA256", async () => {
    expect(signPayload("secret", "body")).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
  it("public tracking hides phone/address, shows COD + code when out", async () => {
    const svc = new DeliveryService();
    const t = await svc.publicTrack("demo-omar-tracking-token");
    expect(t.trackingNumber).toBe("TRK-10481");
    expect(t.codMinor).toBe(8500);
    expect(t).not.toHaveProperty("recipientPhone");
    expect(JSON.stringify(t)).not.toContain("pharmacy");
    expect(t.deliveryCode).toBe("4815");
  });
});
