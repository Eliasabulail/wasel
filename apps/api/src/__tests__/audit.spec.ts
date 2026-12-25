import { describe, expect, it } from "vitest";
import { validateWebhookUrl } from "../domain";
import { PLATFORM } from "../repository";
import { DeliveryService } from "../service";
import { makeService, TEST_PASSWORD } from "./fixtures";

async function login(svc: DeliveryService, email: string) {
  const { token } = await svc.login(email, TEST_PASSWORD);
  return svc.authenticate(token);
}
const base = {
  recipientName: "Test Person", recipientPhone: "+970599999999",
  city: "Ramallah", codMinor: 8500, merchantId: "m-souqly",
};

describe("audit: tenant isolation beyond shipments", () => {
  it("handovers are tenant-scoped for list and approve", async () => {
    const svc = makeService();
    const t2 = await login(svc, "dispatch@hebronfast.ps");
    const t2Handover = await svc.createHandover(t2, "u-t2-driver", "ILS");
    const acc = await login(svc, "accounts@wasel.ps");
    expect((await svc.handovers(acc)).some((h) => h.id === t2Handover.id)).toBe(false);
    await expect(svc.approveHandover(acc, t2Handover.id, 0)).rejects.toThrow(/not found/);
  });

  it("owner cannot mint an API key or webhook for another tenant's merchant", async () => {
    const svc = makeService();
    const owner = await login(svc, "owner@wasel.ps");
    await expect(svc.createApiKey(owner, "x", "m-hebron-shop"))
      .rejects.toThrow(/Unknown merchant/);
    await expect(svc.setWebhook(owner, "https://example.com/hook", "m-hebron-shop"))
      .rejects.toThrow(/Unknown merchant/);
    expect(await svc.repo.listApiKeys(PLATFORM)).toHaveLength(0);
  });

  it("driver cannot list API keys or webhook deliveries", async () => {
    const svc = makeService();
    const driver = await login(svc, "yousef@wasel.ps");
    await expect(svc.listApiKeys(driver)).rejects.toThrow(/cannot/);
    await expect(svc.webhookInfo(driver)).rejects.toThrow(/cannot/);
  });

  it("reports cash and failure reasons stay inside the tenant", async () => {
    const svc = makeService();
    const owner = await login(svc, "owner@wasel.ps");
    const expected = (await svc.repo.listCollections(PLATFORM))
      .filter((c) => c.tenantId === "t1" && !c.handoverId && c.currency === "ILS")
      .reduce((a, c) => a + c.amountMinor, 0);
    const reports = await svc.reports(owner);
    expect(reports.unsettledByCurrency.ILS).toBe(expected);
  });
});

describe("audit: webhook SSRF guard", () => {
  it("accepts public https, rejects http/private/metadata/credential URLs", () => {
    expect(validateWebhookUrl("https://example.com/hook")).toContain("example.com");
    for (const bad of [
      "http://example.com/hook",
      "https://127.0.0.1/hook",
      "https://10.0.0.5/hook",
      "https://172.16.0.5/hook",
      "https://192.168.1.5/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/hook",
      "https://localhost/hook",
      "https://user:pass@example.com/hook",
      "not a url",
    ]) expect(() => validateWebhookUrl(bad), bad).toThrow();
  });
});

describe("audit: money and input validation", () => {
  it("rejects negative/float COD, unknown currency/service, bad weight", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    await expect(svc.createShipment(d, { ...base, codMinor: -5 })).rejects.toThrow(/codMinor/);
    await expect(svc.createShipment(d, { ...base, codMinor: 10.5 })).rejects.toThrow(/codMinor/);
    await expect(svc.createShipment(d, { ...base, currency: "EUR" as never })).rejects.toThrow(/currency/);
    await expect(svc.createShipment(d, { ...base, serviceType: "rocket" as never })).rejects.toThrow(/serviceType/);
    await expect(svc.createShipment(d, { ...base, weightKg: Number.NaN })).rejects.toThrow(/weightKg/);
    await expect(svc.createShipment(d, { ...base, weightKg: -1 })).rejects.toThrow(/weightKg/);
  });

  it("rejects collected cash in a different currency than the shipment", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, base);
    await svc.assign(d, [s.id], "u-yousef");
    const y = await login(svc, "yousef@wasel.ps");
    await svc.transition(y, s.id, { to: "picked_up" });
    await svc.transition(y, s.id, { to: "out_for_delivery" });
    const code = (await svc.shipmentDetail(d, s.id)).proofCode!;
    await expect(svc.transition(y, s.id, {
      to: "delivered", proofType: "code", proofCode: code,
      collectedMinor: 8500, collectedCurrency: "JOD",
    })).rejects.toThrow(/currency/);
    await expect(svc.transition(y, s.id, {
      to: "delivered", proofType: "code", proofCode: code, collectedMinor: 85.5,
    })).rejects.toThrow(/collected/);
  });

  it("board handover detail uses JOD 3-decimal minor units", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    const s = await svc.createShipment(d, { ...base, currency: "JOD", codMinor: 1234 });
    await svc.assign(d, [s.id], "u-yousef");
    const y = await login(svc, "yousef@wasel.ps");
    await svc.transition(y, s.id, { to: "picked_up" });
    await svc.transition(y, s.id, { to: "out_for_delivery" });
    const code = (await svc.shipmentDetail(d, s.id)).proofCode!;
    await svc.transition(y, s.id, {
      to: "delivered", proofType: "code", proofCode: code, collectedMinor: 1234,
    });
    await svc.createHandover(y, "u-yousef", "JOD");
    const board = await svc.board(d);
    const detail = board.needsYou.find((n) => n.kind === "handover"
      && n.detail.includes("JOD"))!.detail;
    expect(detail).toContain("1.234 JOD");
  });

  it("approve rejects float received amount; settlement/handover reject bad currency", async () => {
    const svc = makeService();
    const acc = await login(svc, "accounts@wasel.ps");
    const h = (await svc.handovers(acc))[0]!;
    await expect(svc.approveHandover(acc, h.id, 100.5)).rejects.toThrow(/receivedMinor/);
    await expect(svc.createSettlement(acc, "m-souqly", "EUR" as never)).rejects.toThrow(/currency/);
    await expect(svc.createHandover(acc, "u-yousef", "EUR" as never)).rejects.toThrow(/currency/);
  });
});

describe("audit: auth, pagination, sync, staff invite", () => {
  it("locks the account after 10 failed logins, even for the right password", async () => {
    const svc = makeService();
    for (let i = 0; i < 10; i++)
      await expect(svc.login("owner@wasel.ps", "wrong-password")).rejects.toThrow(/Invalid/);
    await expect(svc.login("owner@wasel.ps", TEST_PASSWORD)).rejects.toThrow(/Too many/);
  });

  it("pagination clamps limit and an unknown cursor ends the list", async () => {
    const svc = makeService();
    const d = await login(svc, "dispatch@wasel.ps");
    expect((await svc.listShipments(d, { limit: "-5" })).items).toHaveLength(1);
    const page = await svc.listShipments(d, { cursor: "shp_does_not_exist" });
    expect(page.items).toHaveLength(0);
    expect(page.nextCursor).toBeNull();
  });

  it("sync rejects malformed queued actions instead of crashing", async () => {
    const svc = makeService();
    const y = await login(svc, "yousef@wasel.ps");
    const r = await svc.sync(y, [{} as never]);
    expect(r.results[0]!.status).toBe("rejected");
  });

  it("invite validates role/email and keeps the driver profile", async () => {
    const svc = makeService();
    const owner = await login(svc, "owner@wasel.ps");
    await expect(svc.inviteStaff(owner, "X", "x@wasel.ps", "superuser" as never, "password-1"))
      .rejects.toThrow(/role/);
    await expect(svc.inviteStaff(owner, "X", "not-an-email", "driver", "password-1"))
      .rejects.toThrow(/email/);
    const created = await svc.inviteStaff(
      owner, "New Driver", "newdriver@wasel.ps", "driver", "password-1",
      undefined, undefined, { phone: "+970599000111", zone: "Nablus", vehicle: "Van", plate: "6-1" },
    );
    expect(created.phone).toBe("+970599000111");
    expect(created.zone).toBe("Nablus");
    expect(created.active).toBe(true);
    expect(created.merchantId).toBeUndefined();
  });
});
