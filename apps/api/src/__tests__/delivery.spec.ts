import { describe, expect, it } from "vitest";
import { formatMoney, toMinor } from "@wasel/shared";
import { calculateFee, settlementTotals, signPayload, validateTransition } from "../domain";
import { DeliveryService } from "../service";
import { InMemoryRepository } from "../repository";
import { makeService, TEST_PASSWORD } from "./fixtures";
import { PLATFORM } from "../repository";

async function login(svc: DeliveryService, email: string) {
  const { token } = await svc.login(email, TEST_PASSWORD);
  return await svc.authenticate(token);
}
const base = { recipientName: "Test Person", recipientPhone: "+970599999999", city: "Ramallah", codMinor: 8500, merchantId: "m-souqly" };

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
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, base);
    await expect(svc.transition(d, s.id, { to: "delivered", proofType: "code", proofCode: "x", collectedMinor: 8500 })).rejects.toThrow(/Invalid transition/);
    await expect(svc.transition(d, s.id, { to: "picked_up" })).rejects.toThrow(/Invalid transition/);
  });
  it("full lifecycle with proof + COD, events appended", async () => {
    const svc = makeService();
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
    const svc = makeService();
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
    const svc = makeService();
    const any = (await svc.repo.listShipments(PLATFORM))[0]!;
    expect(() => validateTransition({ ...any, status: "delivered" }, { to: "created" })).toThrow();
  });
});

describe("tenant isolation", () => {
  it("cross-tenant shipment is invisible and untouchable", async () => {
    const svc = makeService();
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
    const svc = makeService();
    const souqly = await login(svc, "merchant@souqly.ps");
    expect((await svc.listShipments(souqly, { limit: "100" })).items.every((s) => s.merchantId === "m-souqly")).toBe(true);
    const yousef = await login(svc, "yousef@wasel.ps");
    expect((await svc.listShipments(yousef, { limit: "100" })).items.every((s) => s.driverId === "u-yousef")).toBe(true);
    await expect(svc.board(souqly)).rejects.toThrow(/cannot/);
  });
});

describe("pricing, idempotency, CSV", () => {
  it("fee from zone + service + weight", async () => {
    const svc = makeService();
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Ramallah", "standard", 1, "ILS")).toBe(1500);
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Ramallah", "standard", 4.2, "ILS")).toBe(1500 + 3 * 500);
    expect(calculateFee(await svc.repo.listPriceRules(PLATFORM), "t1", "Hebron", "express", 1, "ILS")).toBe(4800);
  });
  it("idempotency key replays instead of duplicating", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    const a = await svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    const b = await svc.createShipment(d, { ...base, idempotencyKey: "order-1" });
    expect(b.id).toBe(a.id);
  });
  it("CSV import creates rows and reports bad rows", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    const r = await svc.importCsv(d, "recipientName,recipientPhone,city,codMinor,merchantId\nA Person,+970591111111,Ramallah,5000,m-souqly\n,+970592222222,Hebron,1000,m-souqly");
    expect(r.created.length).toBe(1);
    expect(r.errors.length).toBe(1);
  });
});

describe("COD handover + settlement math", () => {
  it("handover expected equals unhanded collections; approval records difference", async () => {
    const svc = makeService();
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
    const svc = makeService();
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
    const svc = makeService();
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
    const svc = makeService();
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
    const svc = makeService();
    const t = await svc.publicTrack("fixture-omar-tracking-token");
    expect(t.trackingNumber).toBe("TRK-10481");
    expect(t.codMinor).toBe(8500);
    expect(t).not.toHaveProperty("recipientPhone");
    expect(JSON.stringify(t)).not.toContain("pharmacy");
    expect(t.deliveryCode).toBe("4815");
  });
});

describe("admin bootstrap + change password (no demo data)", () => {
  const env = { ADMIN_EMAIL: "boss@example.ps", ADMIN_PASSWORD: "initial-pass-1" } as NodeJS.ProcessEnv;
  it("fresh install is empty and fails closed without env", async () => {
    const svc = new DeliveryService(new InMemoryRepository());
    await svc.bootstrapAdmin({} as NodeJS.ProcessEnv);
    expect(await svc.repo.listUsers(PLATFORM)).toHaveLength(0);
    expect(await svc.repo.listShipments(PLATFORM)).toHaveLength(0);
    await expect(svc.login("admin@wasel.ps", "demo1234")).rejects.toThrow(/Invalid/);
    await expect(svc.login("boss@example.ps", "initial-pass-1")).rejects.toThrow(/Invalid/);
  });
  it("bootstraps one admin from env, idempotent, password not reset", async () => {
    const svc = new DeliveryService(new InMemoryRepository());
    await svc.bootstrapAdmin(env);
    await svc.bootstrapAdmin(env);
    const users = await svc.repo.listUsers(PLATFORM);
    expect(users).toHaveLength(1);
    expect(users[0]!.role).toBe("platform_admin");
    expect(users[0]!.passwordHash).toMatch(/^scrypt\$/);
    const { token, user } = await svc.login("boss@example.ps", "initial-pass-1");
    await svc.changePassword(user, token, "initial-pass-1", "changed-pass-2", "changed-pass-2");
    await svc.bootstrapAdmin(env); // restart must not reset the changed password
    await expect(svc.login("boss@example.ps", "initial-pass-1")).rejects.toThrow(/Invalid/);
    await expect(svc.login("boss@example.ps", "changed-pass-2")).resolves.toBeTruthy();
  });
  it("change password validates and revokes other sessions", async () => {
    const svc = new DeliveryService(new InMemoryRepository());
    await svc.bootstrapAdmin(env);
    const a = await svc.login("boss@example.ps", "initial-pass-1");
    const b = await svc.login("boss@example.ps", "initial-pass-1");
    await expect(svc.changePassword(a.user, a.token, "wrong", "new-pass-123", "new-pass-123")).rejects.toThrow(/Current/);
    await expect(svc.changePassword(a.user, a.token, "initial-pass-1", "short", "short")).rejects.toThrow(/8/);
    await expect(svc.changePassword(a.user, a.token, "initial-pass-1", "new-pass-123", "mismatch-123")).rejects.toThrow(/match/);
    await svc.changePassword(a.user, a.token, "initial-pass-1", "new-pass-123", "new-pass-123");
    await expect(svc.authenticate(a.token)).resolves.toBeTruthy(); // current kept
    await expect(svc.authenticate(b.token)).rejects.toThrow(/Login/); // other revoked
  });
  it("admin creates company + owner + merchant; owner can ship", async () => {
    const svc = new DeliveryService(new InMemoryRepository());
    await svc.bootstrapAdmin(env);
    const admin = await svc.authenticate((await svc.login("boss@example.ps", "initial-pass-1")).token);
    const board = await svc.board(admin);
    expect(board.total).toBe(0);
    const company = await svc.createTenant(admin, {
      name: "Acme Delivery", branch: "Ramallah hub",
      ownerName: "Omar Owner", ownerEmail: "owner@acme.ps", ownerPassword: "owner-pass-1",
    });
    const owner = await svc.authenticate((await svc.login("owner@acme.ps", "owner-pass-1")).token);
    const merchant = await svc.createMerchant(owner, "Acme Store", "store@acme.ps");
    const shipment = await svc.createShipment(owner, {
      recipientName: "First Customer", recipientPhone: "+970599999999",
      city: "Ramallah", codMinor: 5000,
    });
    expect(shipment.merchantId).toBe(merchant.id);
    expect(shipment.deliveryFeeMinor).toBe(1500);
    expect(company.owner?.email).toBe("owner@acme.ps");
  });
});
