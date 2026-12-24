import { Injectable, OnModuleInit, Optional } from "@nestjs/common";
import { randomBytes } from "crypto";
import {
  Currency, DemoUser, Role, ServiceType, ShipmentStatus,
} from "@wasel/shared";
import {
  AuditEntry, calculateFee, domainErr as err, InternalShipment,
  NotificationLog, Proof, requireRole, settlementTotals, sha256, signPayload,
  TransitionInput, uid, validateTransition,
} from "./domain";
import { createRepositoryFromEnv } from "./postgres-repository";
import { PLATFORM, Repository, TenantContext } from "./repository";
import { DEMO_PASSWORD } from "./store";

export interface CreateShipmentInput {
  merchantId?: string; externalOrderId?: string; recipientName: string; recipientPhone: string;
  city: string; area?: string; landmark?: string; notes?: string; lat?: number; lng?: number;
  zone?: string; weightKg?: number; serviceType?: ServiceType;
  codMinor?: number; currency?: Currency; idempotencyKey?: string;
}

/** Tenant context for repository calls: platform admin sees all tenants
 *  (as before); everyone else is scoped to their own tenant, in SQL and
 *  in the row-level-security settings. */
const ctxOf = (user: DemoUser): TenantContext =>
  user.role === "platform_admin" ? PLATFORM : { tenantId: user.tenantId };

@Injectable()
export class DeliveryService implements OnModuleInit {
  repo: Repository;

  constructor(@Optional() repo?: Repository) {
    this.repo = repo ?? createRepositoryFromEnv();
  }
  /** Nest boot: migrations + seed-if-empty when DATABASE_URL is set. */
  async onModuleInit(): Promise<void> { await this.repo.init(); }
  storageLabel(): string { return this.repo.storageLabel; }

  // ---------- auth ----------
  async demoUsers() {
    return (await this.repo.listUsers(PLATFORM)).map(({ passwordHash: _p, ...u }) => u);
  }
  async login(email: string, password: string) {
    const user = await this.repo.getUserByEmail(PLATFORM, email.toLowerCase());
    if (!user || user.passwordHash !== sha256(password)) throw err(401, "Invalid email or password");
    const token = randomBytes(24).toString("hex");
    await this.repo.insertSession(PLATFORM, sha256(token), user.id, user.tenantId);
    const { passwordHash: _p, ...safe } = user;
    return { token, user: safe };
  }
  async authenticate(token?: string, apiKey?: string): Promise<DemoUser> {
    if (apiKey) {
      const key = await this.repo.getApiKeyByHash(PLATFORM, sha256(apiKey));
      if (!key || key.revoked) throw err(401, "Invalid API key");
      const merchant = (await this.repo.getMerchant(PLATFORM, key.merchantId))!;
      const tenant = (await this.repo.getTenant(PLATFORM, key.tenantId))!;
      return { id: `apikey:${key.id}`, tenantId: key.tenantId, tenantName: tenant.name, name: merchant.name + " (API)", email: merchant.contact, role: "merchant", merchantId: key.merchantId };
    }
    const userId = token
      ? await this.repo.getSessionUserId(PLATFORM, sha256(token.replace(/^Bearer /, "")))
      : undefined;
    const user = userId ? await this.repo.getUser(PLATFORM, userId) : undefined;
    if (!user) throw err(401, "Login required");
    const { passwordHash: _p, ...safe } = user;
    return safe;
  }

  // ---------- tenant-scoped access ----------
  private async visibleShipments(user: DemoUser): Promise<InternalShipment[]> {
    let rows = await this.repo.listShipments(ctxOf(user));
    if (user.role !== "platform_admin") rows = rows.filter((s) => s.tenantId === user.tenantId);
    if (user.role === "merchant") rows = rows.filter((s) => s.merchantId === user.merchantId);
    if (user.role === "driver") rows = rows.filter((s) => s.driverId === user.id);
    return rows;
  }
  private async getShipment(user: DemoUser, id: string): Promise<InternalShipment> {
    const s = await this.repo.getShipment(ctxOf(user), id);
    // Cross-tenant / other-merchant / other-driver access looks like "not found".
    if (!s || s.tenantId !== user.tenantId && user.role !== "platform_admin"
      || user.role === "merchant" && s.merchantId !== user.merchantId
      || user.role === "driver" && s.driverId !== user.id)
      throw err(404, "Shipment not found");
    return s;
  }
  private auditEntry(user: DemoUser, action: string, record: string): AuditEntry {
    return { id: uid("aud"), tenantId: user.tenantId, actor: user.name, action, record, createdAt: new Date().toISOString() };
  }
  private notificationsFor(s: InternalShipment, message: string): NotificationLog[] {
    // In-app log is real. Email/push are honest stubs: logged, not sent,
    // until a provider (and iPhone home-screen install for web push) exists.
    return (["in_app", "email_stub", "push_stub"] as const).map((channel) => ({
      id: uid("ntf"), tenantId: s.tenantId, shipmentId: s.id, channel, message,
      createdAt: new Date().toISOString(),
    }));
  }
  private eventFor(
    user: DemoUser, s: InternalShipment, from: ShipmentStatus | null,
    to: ShipmentStatus, reason?: string, clientEventId?: string,
  ) {
    return {
      id: uid("ev"), tenantId: s.tenantId, shipmentId: s.id, from, to,
      actorId: user.id, actorName: user.name, reason, clientEventId,
      createdAt: new Date().toISOString(),
    };
  }

  async listShipments(user: DemoUser, q: Record<string, string | undefined>) {
    let rows = (await this.visibleShipments(user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  async shipmentDetail(user: DemoUser, id: string) {
    const s = await this.getShipment(user, id);
    return { ...publicShipment(s), proofCode: user.role === "driver" ? undefined : s.proofCode,
      events: await this.repo.listEvents(ctxOf(user), id) };
  }

  async createShipment(user: DemoUser, input: CreateShipmentInput) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    if (!input.recipientName || !input.recipientPhone || !input.city)
      throw err(422, "recipientName, recipientPhone and city are required");
    const merchantId = user.role === "merchant" ? user.merchantId! : input.merchantId ?? "m-souqly";
    const merchant = await this.repo.getMerchant(ctxOf(user), merchantId);
    if (!merchant || (user.role !== "platform_admin" && merchant.tenantId !== user.tenantId))
      throw err(422, "Unknown merchant for this company");
    if (input.idempotencyKey) {
      const existing = await this.repo.findShipmentByIdempotency(
        ctxOf(user), merchant.tenantId, input.idempotencyKey);
      if (existing) return { ...publicShipment(existing), idempotentReplay: true };
    }
    const currency = input.currency ?? "ILS";
    const zone = input.zone ?? input.city;
    const serviceType = input.serviceType ?? "standard";
    const weightKg = input.weightKg ?? 1;
    const rules = await this.repo.listPriceRules(ctxOf(user), merchant.tenantId);
    const fee = calculateFee(rules, merchant.tenantId, zone, serviceType, weightKg, currency);
    const seq = await this.repo.nextTrackingSeq(ctxOf(user));
    const s: InternalShipment = {
      id: uid("shp"), tenantId: merchant.tenantId, merchantId, merchantName: merchant.name,
      trackingNumber: `TRK-${seq}`, trackingToken: randomBytes(18).toString("hex"),
      externalOrderId: input.externalOrderId, recipientName: input.recipientName,
      recipientPhone: input.recipientPhone, city: input.city, area: input.area ?? "",
      landmark: input.landmark ?? "", notes: input.notes ?? "", lat: input.lat, lng: input.lng,
      zone, weightKg, serviceType, status: "created", deliveryFeeMinor: fee,
      codMinor: input.codMinor ?? 0, currency, attempts: 0, stopOrder: 99,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), version: 1,
      proofCode: String(Math.floor(1000 + Math.random() * 9000)), settled: false,
      idempotencyKey: input.idempotencyKey,
    };
    await this.repo.insertShipment(ctxOf(user), {
      shipment: s,
      event: this.eventFor(user, s, null, "created"),
      notifications: this.notificationsFor(s, `${s.trackingNumber} created for ${s.recipientName} in ${s.city}.`),
      audit: this.auditEntry(user, "shipment.create", s.trackingNumber),
    });
    return publicShipment(s);
  }

  async importCsv(user: DemoUser, csv: string) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw err(422, "CSV needs a header row and at least one data row");
    const head = splitCsv(lines[0]!).map((h) => h.trim());
    const created: string[] = []; const errors: string[] = [];
    for (const [idx, line] of lines.slice(1).entries()) {
      const cells = splitCsv(line);
      const row: Record<string, string> = {};
      head.forEach((h, i) => (row[h] = (cells[i] ?? "").trim()));
      try {
        const s = await this.createShipment(user, {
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
    }
    return { created, errors };
  }

  async updateShipment(user: DemoUser, id: string, patch: Partial<CreateShipmentInput>) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    const s = await this.getShipment(user, id);
    if (!["created", "assigned"].includes(s.status))
      throw err(422, `Shipment can only be edited while created/assigned (now ${s.status})`);
    for (const k of ["recipientName", "recipientPhone", "city", "area", "landmark", "notes"] as const)
      if (patch[k] !== undefined) (s as unknown as Record<string, unknown>)[k] = patch[k];
    s.version += 1; s.updatedAt = new Date().toISOString();
    await this.repo.updateShipment(ctxOf(user), s);
    return publicShipment(s);
  }

  async transition(user: DemoUser, id: string, input: TransitionInput) {
    const s = await this.getShipment(user, id);
    if (user.role === "merchant" && input.to !== "cancelled") throw err(403, "Merchants can only cancel");
    if (user.role === "accountant") throw err(403, "Accountants do not change shipment status");
    return publicShipment(await this.applyTransition(user, s, input));
  }

  async applyTransition(
    user: DemoUser, s: InternalShipment, input: TransitionInput,
  ): Promise<InternalShipment> {
    const tenant = (await this.repo.getTenant(ctxOf(user), s.tenantId))!;
    validateTransition(s, input, tenant.maxAttempts);
    const from = s.status;
    s.status = input.to;
    if (input.to === "failed_attempt") s.attempts += 1;
    if (input.to === "created") { s.driverId = undefined; s.driverName = undefined; }
    let collection;
    let proof: Proof | undefined;
    if (input.to === "delivered") {
      s.proofType = input.proofType;
      proof = {
        id: uid("prf"), tenantId: s.tenantId, shipmentId: s.id, type: input.proofType!,
        filePath: input.photoName, signatureData: input.signatureData,
        codeVerified: input.proofType === "code" ? true : undefined,
        actorId: user.id, createdAt: new Date().toISOString(),
      };
      if (s.codMinor > 0) {
        s.collectedMinor = input.collectedMinor; s.collectedCurrency = input.collectedCurrency ?? s.currency;
        collection = {
          id: uid("col"), tenantId: s.tenantId, shipmentId: s.id, driverId: s.driverId ?? user.id,
          amountMinor: input.collectedMinor!, currency: s.collectedCurrency,
          expectedMinor: s.codMinor, differenceMinor: input.collectedMinor! - s.codMinor,
          createdAt: new Date().toISOString(),
        };
      }
    }
    s.version += 1; s.updatedAt = new Date().toISOString();
    await this.repo.saveShipmentChange(ctxOf(user), {
      shipment: s,
      event: this.eventFor(user, s, from, input.to, input.failureReason ?? input.reason, input.clientEventId),
      notifications: this.notificationsFor(
        s, `${s.trackingNumber}: ${from} -> ${input.to}${input.failureReason ? ` (${input.failureReason})` : ""}`),
      collection, proof,
      clientEventId: input.clientEventId,
    });
    void this.fireWebhooks(s, "shipment.status_changed");
    return s;
  }

  async assign(user: DemoUser, shipmentIds: string[], driverId: string) {
    requireRole(user, ["company_owner", "dispatcher"]);
    const driver = await this.repo.getUser(ctxOf(user), driverId);
    if (!driver || driver.role !== "driver" || (user.role !== "platform_admin" && driver.tenantId !== user.tenantId))
      throw err(422, "Unknown driver for this company");
    const results = [];
    for (const id of shipmentIds) {
      try {
        const s = await this.getShipment(user, id);
        if (!["created", "assigned", "failed_attempt"].includes(s.status))
          throw err(422, `Cannot assign a ${s.status} shipment`);
        const from = s.status;
        s.driverId = driver.id; s.driverName = driver.name;
        if (s.status === "created") s.status = "assigned";
        s.version += 1; s.updatedAt = new Date().toISOString();
        await this.repo.saveShipmentChange(ctxOf(user), {
          shipment: s,
          event: this.eventFor(user, s, from, s.status, `Assigned to ${driver.name}`),
          notifications: this.notificationsFor(s, `${s.trackingNumber} assigned to ${driver.name}.`),
        });
        void this.fireWebhooks(s, "shipment.assigned");
        results.push({ id, ok: true, trackingNumber: s.trackingNumber });
      } catch (e) { results.push({ id, ok: false, error: (e as Error).message }); }
    }
    return { results };
  }

  async board(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = await this.visibleShipments(user);
    const count = (st: ShipmentStatus) => rows.filter((s) => s.status === st).length;
    const delivered = count("delivered");
    const onRoad = count("out_for_delivery") + count("picked_up") + count("at_hub");
    const waiting = count("created") + count("assigned");
    const unassigned = rows.filter((s) => s.status === "created");
    const failed = rows.filter((s) => s.status === "failed_attempt");
    const handovers = (await this.repo.listHandovers(ctxOf(user))).filter((h) => h.status === "pending");
    return {
      tenantName: user.tenantName, branch: user.branch, total: rows.length,
      delivered, onRoad, waiting, failed: failed.length,
      needsYou: [
        ...(unassigned.length ? [{ kind: "unassigned", count: unassigned.length, title: "Unassigned parcels", detail: [...new Set(unassigned.map((s) => s.city))].join(" · "), action: "Assign" }] : []),
        ...failed.slice(0, 3).map((s) => ({ kind: "failed", shipmentId: s.id, count: s.attempts, title: s.recipientName, detail: `${s.city} · ${s.driverName ?? ""}`, action: "No answer / retry" })),
        ...handovers.map((h) => ({ kind: "handover", handoverId: h.id, count: 0, title: "Cash handover", detail: `${h.driverName} · expected ${h.expectedMinor / 100} ${h.currency}`, action: "Approve" })),
      ],
      conflicts: await this.repo.listSyncConflicts(ctxOf(user)),
    };
  }

  async drivers(user: DemoUser) {
    const rows = await this.visibleShipments(user);
    const collections = await this.repo.listCollections(ctxOf(user));
    return (await this.repo.listUsers(ctxOf(user)))
      .filter((u) => u.role === "driver")
      .map((d) => ({
        id: d.id, name: d.name, email: d.email,
        activeStops: rows.filter((s) => s.driverId === d.id && ["assigned", "picked_up", "at_hub", "out_for_delivery"].includes(s.status)).length,
        deliveredToday: rows.filter((s) => s.driverId === d.id && s.status === "delivered").length,
        cashHeld: sumByCurrency(collections.filter((c) => c.driverId === d.id && !c.handoverId)),
      }));
  }

  async driverStops(user: DemoUser) {
    requireRole(user, ["driver"]);
    const rows = (await this.visibleShipments(user))
      .filter((s) => ["assigned", "picked_up", "at_hub", "out_for_delivery", "failed_attempt"].includes(s.status))
      .sort((a, b) => a.stopOrder - b.stopOrder);
    const collections = await this.repo.listCollections(ctxOf(user));
    return {
      driver: user.name, stops: rows.map(publicShipment),
      cashHeld: sumByCurrency(collections.filter((c) => c.driverId === user.id && !c.handoverId)),
    };
  }

  /** Offline sync: dedupe by clientEventId, flag conflicts, never overwrite. */
  async sync(user: DemoUser, actions: (TransitionInput & { clientEventId: string; shipmentId: string; baseVersion?: number })[]) {
    requireRole(user, ["driver", "dispatcher", "company_owner"]);
    const results = [];
    for (const a of actions) {
      if (await this.repo.hasClientEvent(PLATFORM, a.clientEventId)) {
        results.push({ clientEventId: a.clientEventId, status: "duplicate" });
        continue;
      }
      try {
        const s = await this.getShipment(user, a.shipmentId);
        if (a.baseVersion !== undefined && a.baseVersion !== s.version) {
          const detail = `Server is at version ${s.version} (${s.status}); driver queued ${a.to} from version ${a.baseVersion}. Flagged for dispatcher.`;
          await this.repo.insertSyncConflict(ctxOf(user), {
            id: uid("cnf"), tenantId: s.tenantId, shipmentId: s.id,
            clientEventId: a.clientEventId, detail, createdAt: new Date().toISOString(),
          });
          results.push({ clientEventId: a.clientEventId, status: "conflict", detail });
          continue;
        }
        await this.applyTransition(user, s, a);
        results.push({ clientEventId: a.clientEventId, status: "applied", shipmentStatus: s.status });
      } catch (e) {
        results.push({ clientEventId: a.clientEventId, status: "rejected", error: (e as Error).message });
      }
    }
    return { results };
  }

  async publicTrack(token: string) {
    const s = await this.repo.findShipmentByToken(PLATFORM, token);
    if (!s) throw err(404, "Tracking link not found");
    const tenant = (await this.repo.getTenant(PLATFORM, s.tenantId))!;
    const events = (await this.repo.listEvents(PLATFORM, s.id))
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
  async changeTime(token: string, note: string) {
    const s = await this.repo.findShipmentByToken(PLATFORM, token);
    if (!s) throw err(404, "Tracking link not found");
    await this.repo.insertChangeTimeRequest(PLATFORM, {
      id: uid("ctr"), tenantId: s.tenantId, shipmentId: s.id,
      note: note || "Recipient asked to change delivery time",
      createdAt: new Date().toISOString(),
    }, this.notificationsFor(s, `${s.trackingNumber}: recipient requested a time change.`));
    return { ok: true };
  }

  // ---------- money ----------
  async handovers(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant", "driver"]);
    return (await this.repo.listHandovers(ctxOf(user)))
      .filter((h) => user.role !== "driver" || h.driverId === user.id);
  }
  async createHandover(user: DemoUser, driverId: string, currency: Currency) {
    requireRole(user, ["driver", "accountant", "company_owner", "dispatcher"]);
    const id = user.role === "driver" ? user.id : driverId;
    const driver = await this.repo.getUser(ctxOf(user), id);
    if (!driver || driver.tenantId !== user.tenantId) throw err(422, "Unknown driver");
    const cols = (await this.repo.listCollections(ctxOf(user)))
      .filter((c) => c.driverId === id && c.currency === currency && !c.handoverId);
    const h = {
      id: uid("hov"), tenantId: user.tenantId, driverId: id, driverName: driver.name,
      date: new Date().toISOString().slice(0, 10), currency,
      expectedMinor: cols.reduce((a, c) => a + c.amountMinor, 0),
      status: "pending" as const, createdAt: new Date().toISOString(),
    };
    await this.repo.insertHandover(ctxOf(user), h, cols.map((c) => c.id));
    return h;
  }
  async approveHandover(user: DemoUser, id: string, receivedMinor: number, approve = true) {
    requireRole(user, ["accountant", "company_owner"]);
    const h = await this.repo.getHandover(ctxOf(user), id);
    if (!h) throw err(404, "Handover not found");
    if (h.status !== "pending") throw err(422, "Handover already decided");
    h.receivedMinor = receivedMinor;
    h.differenceMinor = receivedMinor - h.expectedMinor;
    h.status = approve ? "approved" : "rejected";
    h.approverName = user.name;
    await this.repo.updateHandover(ctxOf(user), h, this.auditEntry(user, `handover.${h.status}`, h.id));
    return h;
  }
  async settlements(user: DemoUser) {
    return (await this.repo.listSettlements(ctxOf(user)))
      .filter((s) => user.role !== "merchant" || s.merchantId === user.merchantId);
  }
  async createSettlement(user: DemoUser, merchantId: string, currency: Currency) {
    requireRole(user, ["accountant", "company_owner"]);
    const merchant = await this.repo.getMerchant(ctxOf(user), merchantId);
    if (!merchant || (user.role !== "platform_admin" && merchant.tenantId !== user.tenantId))
      throw err(422, "Unknown merchant");
    const rows = (await this.repo.listShipments(ctxOf(user))).filter(
      (s) => s.merchantId === merchantId && s.status === "delivered" && !s.settled);
    const totals = settlementTotals(rows, currency);
    if (!totals.shipmentIds.length) throw err(422, `No unsettled delivered ${currency} shipments for ${merchant.name}`);
    const st = {
      id: uid("stl"), tenantId: merchant.tenantId, merchantId, merchantName: merchant.name,
      currency, ...totals, status: "generated" as const, createdAt: new Date().toISOString(),
    };
    const items = rows
      .filter((s) => totals.shipmentIds.includes(s.id))
      .map((s) => ({ shipmentId: s.id, codMinor: s.collectedMinor ?? 0, feeMinor: s.deliveryFeeMinor }));
    await this.repo.insertSettlement(
      ctxOf(user), st, items, this.auditEntry(user, "settlement.generate", st.id));
    return st;
  }

  // ---------- merchant integrations ----------
  async createApiKey(user: DemoUser, label: string) {
    requireRole(user, ["merchant", "company_owner"]);
    const merchantId = user.role === "merchant" ? user.merchantId! : "m-souqly";
    const raw = "wasel_live_" + randomBytes(18).toString("hex");
    const key = { id: uid("key"), tenantId: user.tenantId, merchantId, label: label || "API key", keyHash: sha256(raw), prefix: raw.slice(0, 14), createdAt: new Date().toISOString(), revoked: false };
    await this.repo.insertApiKey(ctxOf(user), key);
    return { id: key.id, label: key.label, prefix: key.prefix, apiKey: raw, note: "Shown once. Only a hash is stored." };
  }
  async listApiKeys(user: DemoUser) {
    return (await this.repo.listApiKeys(ctxOf(user)))
      .filter((k) => user.role !== "merchant" || k.merchantId === user.merchantId)
      .map(({ keyHash: _h, ...k }) => k);
  }
  async setWebhook(user: DemoUser, url: string) {
    requireRole(user, ["merchant", "company_owner"]);
    if (!/^https?:\/\//.test(url)) throw err(422, "Webhook URL must start with http(s)://");
    const merchantId = user.role === "merchant" ? user.merchantId! : "m-souqly";
    const hook = await this.repo.upsertWebhook(ctxOf(user), {
      id: uid("whk"), tenantId: user.tenantId, merchantId, url,
      secret: "whsec_" + randomBytes(12).toString("hex"), active: true,
    });
    return { url: hook.url, secret: hook.secret };
  }
  async webhookInfo(user: DemoUser) {
    const merchantId = user.role === "merchant" ? user.merchantId : undefined;
    const webhooks = await this.repo.listWebhooks(ctxOf(user), merchantId);
    const deliveries = await this.repo.listWebhookDeliveries(ctxOf(user));
    return {
      webhooks: webhooks.map((w) => ({ url: w.url, active: w.active })),
      deliveries: deliveries
        .filter((d) => !merchantId || d.merchantId === merchantId).slice(-30).reverse(),
    };
  }
  private async fireWebhooks(s: InternalShipment, event: string) {
    const ctx: TenantContext = { tenantId: s.tenantId };
    for (const hook of (await this.repo.listWebhooks(ctx, s.merchantId)).filter((w) => w.active)) {
      const body = JSON.stringify({ event, trackingNumber: s.trackingNumber, externalOrderId: s.externalOrderId, status: s.status, at: new Date().toISOString() });
      const delivery: import("./domain").WebhookDelivery = { id: uid("whd"), tenantId: s.tenantId, merchantId: s.merchantId, url: hook.url, event, status: "pending", attempts: 1, createdAt: new Date().toISOString() };
      await this.repo.insertWebhookDelivery(ctx, delivery);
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
      await this.repo.updateWebhookDelivery(ctx, delivery);
    }
  }

  async notifications(user: DemoUser) {
    const ids = new Set((await this.visibleShipments(user)).map((s) => s.id));
    return (await this.repo.listNotifications(ctxOf(user)))
      .filter((n) => ids.has(n.shipmentId)).slice(-60).reverse();
  }
  async reports(user: DemoUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = await this.visibleShipments(user);
    const delivered = rows.filter((s) => s.status === "delivered").length;
    const failed = rows.filter((s) => s.status === "failed_attempt" || s.status === "returned").length;
    const reasons: Record<string, number> = {};
    for (const e of await this.repo.listEvents(ctxOf(user)))
      if (e.to === "failed_attempt" && e.reason) reasons[e.reason] = (reasons[e.reason] ?? 0) + 1;
    const ageing = rows.filter((s) => s.status === "delivered" && !s.settled)
      .map((s) => ({ trackingNumber: s.trackingNumber, merchantName: s.merchantName, codMinor: s.collectedMinor ?? 0, currency: s.currency, days: Math.max(0, Math.floor((Date.now() - Date.parse(s.updatedAt)) / 86400_000)) }));
    const collections = await this.repo.listCollections(ctxOf(user));
    return {
      successRate: delivered + failed ? Math.round((delivered / (delivered + failed)) * 100) : 100,
      delivered, failed, failureReasons: reasons,
      drivers: await this.drivers(user), codAgeing: ageing,
      unsettledByCurrency: sumByCurrency(collections),
    };
  }
  async tenants(user: DemoUser) {
    requireRole(user, ["platform_admin", "company_owner"]);
    const tenants = await this.repo.listTenants(ctxOf(user));
    const users = await this.repo.listUsers(ctxOf(user));
    const merchants = await this.repo.listMerchants(ctxOf(user));
    return tenants.map((t) => ({
      ...t,
      staff: users.filter((u) => u.tenantId === t.id).map(({ passwordHash: _p, ...u }) => u),
      merchants: merchants.filter((m) => m.tenantId === t.id),
    }));
  }
  async createTenant(user: DemoUser, name: string, branch: string) {
    requireRole(user, ["platform_admin"]);
    const t = { id: uid("t"), name, plan: "starter", branch: branch || "Main hub", maxAttempts: 3, brandingColor: "#141433" };
    await this.repo.insertTenant(PLATFORM, t);
    return t;
  }
  async inviteStaff(user: DemoUser, name: string, email: string, role: Role) {
    requireRole(user, ["company_owner", "platform_admin"]);
    if (await this.repo.getUserByEmail(PLATFORM, email.toLowerCase()))
      throw err(422, "Email already in use");
    const u = { id: uid("u"), tenantId: user.tenantId, tenantName: user.tenantName, name, email: email.toLowerCase(), role, branch: user.branch, passwordHash: sha256(DEMO_PASSWORD) };
    await this.repo.insertUser(PLATFORM, u);
    const { passwordHash: _p, ...safe } = u;
    return { ...safe, note: `Demo invite: password is ${DEMO_PASSWORD} until real email invites (Supabase Auth) are wired.` };
  }
  async priceRules(user: DemoUser) {
    return (await this.repo.listPriceRules(ctxOf(user), user.tenantId))
      .filter((r) => r.currency === "ILS");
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
