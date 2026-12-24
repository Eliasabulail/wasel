import { Injectable } from "@nestjs/common";
import { randomBytes } from "crypto";
import {
  Currency, DemoUser, Role, ServiceType, ShipmentStatus,
} from "@wasel/shared";
import {
  calculateFee, domainErr as err, InternalShipment, Repository, requireRole,
  settlementTotals, sha256, signPayload, TransitionInput, uid, validateTransition,
} from "./domain";
import { createSeededRepository, DEMO_PASSWORD } from "./store";

export interface CreateShipmentInput {
  merchantId?: string; externalOrderId?: string; recipientName: string; recipientPhone: string;
  city: string; area?: string; landmark?: string; notes?: string; lat?: number; lng?: number;
  zone?: string; weightKg?: number; serviceType?: ServiceType;
  codMinor?: number; currency?: Currency; idempotencyKey?: string;
}

@Injectable()
export class DeliveryService {
  repo: Repository = createSeededRepository();
  private trackingSeq = 10500;

  // ---------- auth ----------
  demoUsers() {
    return [...this.repo.users.values()].map(({ passwordHash: _p, ...u }) => u);
  }
  login(email: string, password: string) {
    const user = [...this.repo.users.values()].find((u) => u.email === email.toLowerCase());
    if (!user || user.passwordHash !== sha256(password)) throw err(401, "Invalid email or password");
    const token = randomBytes(24).toString("hex");
    this.repo.tokens.set(token, user.id);
    const { passwordHash: _p, ...safe } = user;
    return { token, user: safe };
  }
  authenticate(token?: string, apiKey?: string): DemoUser {
    if (apiKey) {
      const key = this.repo.apiKeys.find((k) => !k.revoked && k.keyHash === sha256(apiKey));
      if (!key) throw err(401, "Invalid API key");
      const merchant = this.repo.merchants.get(key.merchantId)!;
      return { id: `apikey:${key.id}`, tenantId: key.tenantId, tenantName: this.repo.tenants.get(key.tenantId)!.name, name: merchant.name + " (API)", email: merchant.contact, role: "merchant", merchantId: key.merchantId };
    }
    const userId = token ? this.repo.tokens.get(token.replace(/^Bearer /, "")) : undefined;
    const user = userId ? this.repo.users.get(userId) : undefined;
    if (!user) throw err(401, "Login required");
    const { passwordHash: _p, ...safe } = user;
    return safe;
  }

  // ---------- tenant-scoped access ----------
  private visibleShipments(user: DemoUser): InternalShipment[] {
    let rows = [...this.repo.shipments.values()];
    if (user.role !== "platform_admin") rows = rows.filter((s) => s.tenantId === user.tenantId);
    if (user.role === "merchant") rows = rows.filter((s) => s.merchantId === user.merchantId);
    if (user.role === "driver") rows = rows.filter((s) => s.driverId === user.id);
    return rows;
  }
  private getShipment(user: DemoUser, id: string): InternalShipment {
    const s = this.repo.shipments.get(id);
    // Cross-tenant / other-merchant / other-driver access looks like "not found".
    if (!s || !this.visibleShipments(user).some((r) => r.id === id)) throw err(404, "Shipment not found");
    return s;
  }
  private audit(user: DemoUser, action: string, record: string) {
    this.repo.audit.push({ id: uid("aud"), tenantId: user.tenantId, actor: user.name, action, record, createdAt: new Date().toISOString() });
  }

  listShipments(user: DemoUser, q: Record<string, string | undefined>) {
    let rows = this.visibleShipments(user).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (q.status) rows = rows.filter((s) => s.status === q.status);
    if (q.zone) rows = rows.filter((s) => s.zone === q.zone);
    if (q.driverId) rows = rows.filter((s) => s.driverId === q.driverId);
    if (q.date) rows = rows.filter((s) => s.createdAt.startsWith(q.date!));
    if (q.search) rows = rows.filter((s) => (s.trackingNumber + s.recipientName + s.city).toLowerCase().includes(q.search!.toLowerCase()));
    const limit = Math.min(100, Number(q.limit ?? 50) || 50);
    const start = q.cursor ? rows.findIndex((s) => s.id === q.cursor) + 1 : 0;
    const page = rows.slice(start, start + limit);
    return { items: page.map(publicShipment), nextCursor: start + limit < rows.length ? page[page.length - 1]?.id : null, total: rows.length };
  }
  shipmentDetail(user: DemoUser, id: string) {
    const s = this.getShipment(user, id);
    return { ...publicShipment(s), proofCode: user.role === "driver" ? undefined : s.proofCode,
      events: this.repo.events.filter((e) => e.shipmentId === id) };
  }

  createShipment(user: DemoUser, input: CreateShipmentInput) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    if (!input.recipientName || !input.recipientPhone || !input.city)
      throw err(422, "recipientName, recipientPhone and city are required");
    const merchantId = user.role === "merchant" ? user.merchantId! : input.merchantId ?? "m-souqly";
    const merchant = this.repo.merchants.get(merchantId);
    if (!merchant || (user.role !== "platform_admin" && merchant.tenantId !== user.tenantId))
      throw err(422, "Unknown merchant for this company");
    if (input.idempotencyKey) {
      const existing = [...this.repo.shipments.values()].find(
        (s) => s.tenantId === merchant.tenantId && s.idempotencyKey === input.idempotencyKey);
      if (existing) return { ...publicShipment(existing), idempotentReplay: true };
    }
    const currency = input.currency ?? "ILS";
    const zone = input.zone ?? input.city;
    const serviceType = input.serviceType ?? "standard";
    const weightKg = input.weightKg ?? 1;
    const fee = calculateFee(this.repo.priceRules, merchant.tenantId, zone, serviceType, weightKg, currency);
    this.trackingSeq += 1;
    const s: InternalShipment = {
      id: uid("shp"), tenantId: merchant.tenantId, merchantId, merchantName: merchant.name,
      trackingNumber: `TRK-${this.trackingSeq}`, trackingToken: randomBytes(18).toString("hex"),
      externalOrderId: input.externalOrderId, recipientName: input.recipientName,
      recipientPhone: input.recipientPhone, city: input.city, area: input.area ?? "",
      landmark: input.landmark ?? "", notes: input.notes ?? "", lat: input.lat, lng: input.lng,
      zone, weightKg, serviceType, status: "created", deliveryFeeMinor: fee,
      codMinor: input.codMinor ?? 0, currency, attempts: 0, stopOrder: 99,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: 1,
      proofCode: String(Math.floor(1000 + Math.random() * 9000)), settled: false,
      idempotencyKey: input.idempotencyKey,
    };
    this.repo.shipments.set(s.id, s);
    this.appendEvent(user, s, null, "created");
    this.notify(s, `${s.trackingNumber} created for ${s.recipientName} in ${s.city}.`);
    this.audit(user, "shipment.create", s.trackingNumber);
    return publicShipment(s);
  }

  importCsv(user: DemoUser, csv: string) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw err(422, "CSV needs a header row and at least one data row");
    const head = splitCsv(lines[0]!).map((h) => h.trim());
    const created: string[] = []; const errors: string[] = [];
    lines.slice(1).forEach((line, idx) => {
      const cells = splitCsv(line);
      const row: Record<string, string> = {};
      head.forEach((h, i) => (row[h] = (cells[i] ?? "").trim()));
      try {
        const s = this.createShipment(user, {
          merchantId: row.merchantId || undefined, recipientName: row.recipientName ?? "",
          recipientPhone: row.recipientPhone ?? "", city: row.city ?? "", area: row.area,
          landmark: row.landmark, notes: row.notes, zone: row.zone || row.city,
          weightKg: Number(row.weightKg || 1), codMinor: Number(row.codMinor || 0),
          currency: (row.currency as Currency) || "ILS",
          serviceType: (row.serviceType as ServiceType) || "standard",
          idempotencyKey: row.idempotencyKey || undefined, externalOrderId: row.externalOrderId || undefined,
        });
        created.push(s.trackingNumber);
      } catch (e) { errors.push(`Row ${idx + 2}: ${(e as Error).message}`); }
    });
    return { created, errors };
  }

  updateShipment(user: DemoUser, id: string, patch: Partial<CreateShipmentInput>) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    const s = this.getShipment(user, id);
    if (!["created", "assigned"].includes(s.status))
      throw err(422, `Shipment can only be edited while created/assigned (now ${s.status})`);
    for (const k of ["recipientName", "recipientPhone", "city", "area", "landmark", "notes"] as const)
      if (patch[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = patch[k];
    s.version += 1; s.updatedAt = new Date().toISOString();
    return publicShipment(s);
  }

  transition(user: DemoUser, id: string, input: TransitionInput) {
    const s = this.getShipment(user, id);
    if (user.role === "merchant" && input.to !== "cancelled") throw err(403, "Merchants can only cancel");
    if (user.role === "accountant") throw err(403, "Accountants do not change shipment status");
    return publicShipment(this.applyTransition(user, s, input));
  }

  applyTransition(user: DemoUser, s: InternalShipment, input: TransitionInput): InternalShipment {
    const tenant = this.repo.tenants.get(s.tenantId)!;
    validateTransition(s, input, tenant.maxAttempts);
    const from = s.status;
    s.status = input.to;
    if (input.to === "failed_attempt") s.attempts += 1;
    if (input.to === "created") { s.driverId = undefined; s.driverName = undefined; }
    if (input.to === "delivered") {
      s.proofType = input.proofType;
      if (s.codMinor > 0) {
        s.collectedMinor = input.collectedMinor; s.collectedCurrency = input.collectedCurrency ?? s.currency;
        this.repo.collections.push({
          id: uid("col"), tenantId: s.tenantId, shipmentId: s.id, driverId: s.driverId ?? user.id,
          amountMinor: input.collectedMinor!, currency: s.collectedCurrency,
          expectedMinor: s.codMinor, differenceMinor: input.collectedMinor! - s.codMinor,
          createdAt: new Date().toISOString(),
        });
      }
    }
    s.version += 1; s.updatedAt = new Date().toISOString();
    this.appendEvent(user, s, from, input.to, input.failureReason ?? input.reason, input.clientEventId);
    this.notify(s, `${s.trackingNumber}: ${from} -> ${input.to}${input.failureReason ? ` (${input.failureReason})` : ""}`);
    void this.fireWebhooks(s, "shipment.status_changed");
    return s;
  }

  private appendEvent(user: DemoUser, s: InternalShipment, from: ShipmentStatus | null, to: ShipmentStatus, reason?: string, clientEventId?: string) {
    this.repo.events.push({
      id: uid("ev"), tenantId: s.tenantId, shipmentId: s.id, from, to,
      actorId: user.id, actorName: user.name, reason, clientEventId,
      createdAt: new Date().toISOString(),
    });
  }
  private notify(s: InternalShipment, message: string) {
    // In-app log is real. Email/push are honest stubs: logged, not sent,
    // until a provider (and iPhone home-screen install for web push) exists.
    for (const channel of ["in_app", "email_stub", "push_stub"] as const)
      this.repo.notifications.push({ id: uid("ntf"), tenantId: s.tenantId, shipmentId: s.id, channel, message, createdAt: new Date().toISOString() });
  }

  assign(user: DemoUser, shipmentIds: string[], driverId: string) {
    requireRole(user, ["company_owner", "dispatcher"]);
    const driver = this.repo.users.get(driverId);
    if (!driver || driver.role !== "driver" || (user.role !== "platform_admin" && driver.tenantId !== user.tenantId))
      throw err(422, "Unknown driver for this company");
    const results = shipmentIds.map((id) => {
      try {
        const s = this.getShipment(user, id);
        if (!["created", "assigned", "failed_attempt"].includes(s.status))
          throw err(422, `Cannot assign a ${s.status} shipment`);
        const from = s.status;
        s.driverId = driver.id; s.driverName = driver.name;
        if (s.status === "created") s.status = "assigned";
        s.version += 1; s.updatedAt = new Date().toISOString();
        this.appendEvent(user, s, from, s.status, `Assigned to ${driver.name}`);
        this.notify(s, `${s.trackingNumber} assigned to ${driver.name}.`);
        void this.fireWebhooks(s, "shipment.assigned");
        return { id, ok: true, trackingNumber: s.trackingNumber };
      } catch (e) { return { id, ok: false, error: (e as Error).message }; }
    });
    return { results };
  }

  board(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = this.visibleShipments(user);
    const count = (st: ShipmentStatus) => rows.filter((s) => s.status === st).length;
    const delivered = count("delivered");
    const onRoad = count("out_for_delivery") + count("picked_up") + count("at_hub");
    const waiting = count("created") + count("assigned");
    const unassigned = rows.filter((s) => s.status === "created");
    const failed = rows.filter((s) => s.status === "failed_attempt");
    const handovers = this.repo.handovers.filter((h) => h.status === "pending" && (user.role === "platform_admin" || h.tenantId === user.tenantId));
    return {
      tenantName: user.tenantName, branch: user.branch, total: rows.length,
      delivered, onRoad, waiting, failed: failed.length,
      needsYou: [
        ...(unassigned.length ? [{ kind: "unassigned", count: unassigned.length, title: "Unassigned parcels", detail: [...new Set(unassigned.map((s) => s.city))].join(" · "), action: "Assign" }] : []),
        ...failed.slice(0, 3).map((s) => ({ kind: "failed", shipmentId: s.id, count: s.attempts, title: s.recipientName, detail: `${s.city} · ${s.driverName ?? ""}`, action: "No answer / retry" })),
        ...handovers.map((h) => ({ kind: "handover", handoverId: h.id, count: 0, title: "Cash handover", detail: `${h.driverName} · expected ${h.expectedMinor / 100} ${h.currency}`, action: "Approve" })),
      ],
      conflicts: this.repo.syncConflicts.filter((c) => user.role === "platform_admin" || c.tenantId === user.tenantId),
    };
  }

  drivers(user: DemoUser) {
    const rows = this.visibleShipments(user);
    return [...this.repo.users.values()]
      .filter((u) => u.role === "driver" && (user.role === "platform_admin" || u.tenantId === user.tenantId))
      .map((d) => ({
        id: d.id, name: d.name, email: d.email,
        activeStops: rows.filter((s) => s.driverId === d.id && ["assigned", "picked_up", "at_hub", "out_for_delivery"].includes(s.status)).length,
        deliveredToday: rows.filter((s) => s.driverId === d.id && s.status === "delivered").length,
        cashHeld: sumByCurrency(this.repo.collections.filter((c) => c.driverId === d.id && !c.handoverId)),
      }));
  }

  driverStops(user: DemoUser) {
    requireRole(user, ["driver"]);
    const rows = this.visibleShipments(user)
      .filter((s) => ["assigned", "picked_up", "at_hub", "out_for_delivery", "failed_attempt"].includes(s.status))
      .sort((a, b) => a.stopOrder - b.stopOrder);
    return {
      driver: user.name, stops: rows.map(publicShipment),
      cashHeld: sumByCurrency(this.repo.collections.filter((c) => c.driverId === user.id && !c.handoverId)),
    };
  }

  /** Offline sync: dedupe by clientEventId, flag conflicts, never overwrite. */
  sync(user: DemoUser, actions: (TransitionInput & { clientEventId: string; shipmentId: string; baseVersion?: number })[]) {
    requireRole(user, ["driver", "dispatcher", "company_owner"]);
    return {
      results: actions.map((a) => {
        if (this.repo.processedClientEvents.has(a.clientEventId))
          return { clientEventId: a.clientEventId, status: "duplicate" };
        try {
          const s = this.getShipment(user, a.shipmentId);
          if (a.baseVersion !== undefined && a.baseVersion !== s.version) {
            this.repo.processedClientEvents.add(a.clientEventId);
            const detail = `Server is at version ${s.version} (${s.status}); driver queued ${a.to} from version ${a.baseVersion}. Flagged for dispatcher.`;
            this.repo.syncConflicts.push({ id: uid("cnf"), tenantId: s.tenantId, shipmentId: s.id, clientEventId: a.clientEventId, detail, createdAt: new Date().toISOString() });
            return { clientEventId: a.clientEventId, status: "conflict", detail };
          }
          this.applyTransition(user, s, a);
          this.repo.processedClientEvents.add(a.clientEventId);
          return { clientEventId: a.clientEventId, status: "applied", shipmentStatus: s.status };
        } catch (e) {
          return { clientEventId: a.clientEventId, status: "rejected", error: (e as Error).message };
        }
      }),
    };
  }

  publicTrack(token: string) {
    const s = [...this.repo.shipments.values()].find((r) => r.trackingToken === token);
    if (!s) throw err(404, "Tracking link not found");
    const tenant = this.repo.tenants.get(s.tenantId)!;
    const events = this.repo.events.filter((e) => e.shipmentId === s.id)
      .map((e) => ({ to: e.to, createdAt: e.createdAt }));
    return {
      trackingNumber: s.trackingNumber, merchantName: s.merchantName, companyName: tenant.name,
      brandingColor: tenant.brandingColor, status: s.status, city: s.city,
      recipientFirstName: s.recipientName.split(" ")[0],
      codMinor: s.codMinor, currency: s.currency, driverName: s.driverName,
      driverPhone: s.driverId ? "+970590000000" : undefined,
      deliveryCode: s.status === "out_for_delivery" ? s.proofCode : undefined,
      events,
    };
  }
  changeTime(token: string, note: string) {
    const s = [...this.repo.shipments.values()].find((r) => r.trackingToken === token);
    if (!s) throw err(404, "Tracking link not found");
    this.repo.changeTimeRequests.push({ id: uid("ctr"), tenantId: s.tenantId, shipmentId: s.id, note: note || "Recipient asked to change delivery time", createdAt: new Date().toISOString() });
    this.notify(s, `${s.trackingNumber}: recipient requested a time change.`);
    return { ok: true };
  }

  // ---------- money ----------
  handovers(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant", "driver"]);
    return this.repo.handovers.filter((h) =>
      (user.role === "platform_admin" || h.tenantId === user.tenantId) &&
      (user.role !== "driver" || h.driverId === user.id));
  }
  createHandover(user: DemoUser, driverId: string, currency: Currency) {
    requireRole(user, ["driver", "accountant", "company_owner", "dispatcher"]);
    const id = user.role === "driver" ? user.id : driverId;
    const driver = this.repo.users.get(id);
    if (!driver || driver.tenantId !== user.tenantId) throw err(422, "Unknown driver");
    const cols = this.repo.collections.filter((c) => c.driverId === id && c.currency === currency && !c.handoverId);
    const h = {
      id: uid("hov"), tenantId: user.tenantId, driverId: id, driverName: driver.name,
      date: new Date().toISOString().slice(0, 10), currency,
      expectedMinor: cols.reduce((a, c) => a + c.amountMinor, 0),
      status: "pending" as const, createdAt: new Date().toISOString(),
    };
    cols.forEach((c) => (c.handoverId = h.id));
    this.repo.handovers.push(h);
    return h;
  }
  approveHandover(user: DemoUser, id: string, receivedMinor: number, approve = true) {
    requireRole(user, ["accountant", "company_owner"]);
    const h = this.repo.handovers.find((r) => r.id === id && (user.role === "platform_admin" || r.tenantId === user.tenantId));
    if (!h) throw err(404, "Handover not found");
    if (h.status !== "pending") throw err(422, "Handover already decided");
    h.receivedMinor = receivedMinor;
    h.differenceMinor = receivedMinor - h.expectedMinor;
    h.status = approve ? "approved" : "rejected";
    h.approverName = user.name;
    this.audit(user, `handover.${h.status}`, h.id);
    return h;
  }
  settlements(user: DemoUser) {
    return this.repo.settlements.filter((s) =>
      (user.role === "platform_admin" || s.tenantId === user.tenantId) &&
      (user.role !== "merchant" || s.merchantId === user.merchantId));
  }
  createSettlement(user: DemoUser, merchantId: string, currency: Currency) {
    requireRole(user, ["accountant", "company_owner"]);
    const merchant = this.repo.merchants.get(merchantId);
    if (!merchant || (user.role !== "platform_admin" && merchant.tenantId !== user.tenantId))
      throw err(422, "Unknown merchant");
    const rows = [...this.repo.shipments.values()].filter(
      (s) => s.merchantId === merchantId && s.status === "delivered" && !s.settled);
    const totals = settlementTotals(rows, currency);
    if (!totals.shipmentIds.length) throw err(422, `No unsettled delivered ${currency} shipments for ${merchant.name}`);
    const st = {
      id: uid("stl"), tenantId: merchant.tenantId, merchantId, merchantName: merchant.name,
      currency, ...totals, status: "generated" as const, createdAt: new Date().toISOString(),
    };
    rows.filter((s) => totals.shipmentIds.includes(s.id)).forEach((s) => (s.settled = true));
    this.repo.settlements.push(st);
    this.audit(user, "settlement.generate", st.id);
    return st;
  }

  // ---------- merchant integrations ----------
  createApiKey(user: DemoUser, label: string) {
    requireRole(user, ["merchant", "company_owner"]);
    const merchantId = user.role === "merchant" ? user.merchantId! : "m-souqly";
    const raw = "wasel_live_" + randomBytes(18).toString("hex");
    const key = { id: uid("key"), tenantId: user.tenantId, merchantId, label: label || "API key", keyHash: sha256(raw), prefix: raw.slice(0, 14), createdAt: new Date().toISOString(), revoked: false };
    this.repo.apiKeys.push(key);
    return { id: key.id, label: key.label, prefix: key.prefix, apiKey: raw, note: "Shown once. Only a hash is stored." };
  }
  listApiKeys(user: DemoUser) {
    return this.repo.apiKeys
      .filter((k) => k.tenantId === user.tenantId && (user.role !== "merchant" || k.merchantId === user.merchantId))
      .map(({ keyHash: _h, ...k }) => k);
  }
  setWebhook(user: DemoUser, url: string) {
    requireRole(user, ["merchant", "company_owner"]);
    if (!/^https?:\/\//.test(url)) throw err(422, "Webhook URL must start with http(s)://");
    const merchantId = user.role === "merchant" ? user.merchantId! : "m-souqly";
    const existing = this.repo.webhooks.find((w) => w.merchantId === merchantId);
    if (existing) { existing.url = url; existing.active = true; return { url, secret: existing.secret }; }
    const hook = { id: uid("whk"), tenantId: user.tenantId, merchantId, url, secret: "whsec_" + randomBytes(12).toString("hex"), active: true };
    this.repo.webhooks.push(hook);
    return { url, secret: hook.secret };
  }
  webhookInfo(user: DemoUser) {
    const merchantId = user.role === "merchant" ? user.merchantId : undefined;
    return {
      webhooks: this.repo.webhooks.filter((w) => w.tenantId === user.tenantId && (!merchantId || w.merchantId === merchantId)).map((w) => ({ url: w.url, active: w.active })),
      deliveries: this.repo.webhookDeliveries.filter((d) => d.tenantId === user.tenantId && (!merchantId || d.merchantId === merchantId)).slice(-30).reverse(),
    };
  }
  private async fireWebhooks(s: InternalShipment, event: string) {
    for (const hook of this.repo.webhooks.filter((w) => w.merchantId === s.merchantId && w.active)) {
      const body = JSON.stringify({ event, trackingNumber: s.trackingNumber, externalOrderId: s.externalOrderId, status: s.status, at: new Date().toISOString() });
      const delivery: import("./domain").WebhookDelivery = { id: uid("whd"), tenantId: s.tenantId, merchantId: s.merchantId, url: hook.url, event, status: "pending", attempts: 1, createdAt: new Date().toISOString() };
      this.repo.webhookDeliveries.push(delivery);
      try {
        const res = await fetch(hook.url, {
          method: "POST", headers: { "content-type": "application/json", "x-wasel-signature": signPayload(hook.secret, body) },
          body, signal: AbortSignal.timeout(3000),
        });
        delivery.httpStatus = res.status;
        delivery.status = res.ok ? "delivered" : "failed";
        if (!res.ok) delivery.error = `HTTP ${res.status}`;
      } catch (e) {
        delivery.status = "failed"; delivery.error = (e as Error).message;
      }
    }
  }

  notifications(user: DemoUser) {
    const ids = new Set(this.visibleShipments(user).map((s) => s.id));
    return this.repo.notifications.filter((n) => ids.has(n.shipmentId)).slice(-60).reverse();
  }
  reports(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = this.visibleShipments(user);
    const delivered = rows.filter((s) => s.status === "delivered").length;
    const failed = rows.filter((s) => s.status === "failed_attempt" || s.status === "returned").length;
    const reasons: Record<string, number> = {};
    for (const e of this.repo.events)
      if (e.to === "failed_attempt" && e.reason) reasons[e.reason] = (reasons[e.reason] ?? 0) + 1;
    const ageing = rows.filter((s) => s.status === "delivered" && !s.settled)
      .map((s) => ({ trackingNumber: s.trackingNumber, merchantName: s.merchantName, codMinor: s.collectedMinor ?? 0, currency: s.currency, days: Math.max(0, Math.floor((Date.now() - Date.parse(s.updatedAt)) / 86400_000)) }));
    return {
      successRate: delivered + failed ? Math.round((delivered / (delivered + failed)) * 100) : 100,
      delivered, failed, failureReasons: reasons,
      drivers: this.drivers(user), codAgeing: ageing,
      unsettledByCurrency: sumByCurrency(this.repo.collections.filter((c) => c.tenantId === user.tenantId)),
    };
  }
  tenants(user: DemoUser) {
    requireRole(user, ["platform_admin", "company_owner"]);
    return [...this.repo.tenants.values()].filter((t) => user.role === "platform_admin" || t.id === user.tenantId)
      .map((t) => ({ ...t, staff: [...this.repo.users.values()].filter((u) => u.tenantId === t.id).map(({ passwordHash: _p, ...u }) => u),
        merchants: [...this.repo.merchants.values()].filter((m) => m.tenantId === t.id) }));
  }
  createTenant(user: DemoUser, name: string, branch: string) {
    requireRole(user, ["platform_admin"]);
    const t = { id: uid("t"), name, plan: "starter", branch: branch || "Main hub", maxAttempts: 3, brandingColor: "#141433" };
    this.repo.tenants.set(t.id, t);
    return t;
  }
  inviteStaff(user: DemoUser, name: string, email: string, role: Role) {
    requireRole(user, ["company_owner", "platform_admin"]);
    if ([...this.repo.users.values()].some((u) => u.email === email.toLowerCase())) throw err(422, "Email already in use");
    const u = { id: uid("u"), tenantId: user.tenantId, tenantName: user.tenantName, name, email: email.toLowerCase(), role, branch: user.branch, passwordHash: sha256(DEMO_PASSWORD) };
    this.repo.users.set(u.id, u);
    const { passwordHash: _p, ...safe } = u;
    return { ...safe, note: `Demo invite: password is ${DEMO_PASSWORD} until real email invites (Supabase Auth) are wired.` };
  }
  priceRules(user: DemoUser) {
    return this.repo.priceRules.filter((r) => r.tenantId === user.tenantId && r.currency === "ILS");
  }
}

export function publicShipment(s: InternalShipment) {
  const { proofCode: _c, idempotencyKey: _k, settled: _s, ...rest } = s;
  return rest;
}
export function sumByCurrency(rows: { amountMinor: number; currency: Currency }[]) {
  const out: Partial<Record<Currency, number>> = {};
  for (const r of rows) out[r.currency] = (out[r.currency] ?? 0) + r.amountMinor;
  return out;
}
function splitCsv(line: string): string[] {
  const out: string[] = []; let cur = ""; let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
