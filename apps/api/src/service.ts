import { Injectable, Logger, OnModuleInit, Optional } from "@nestjs/common";
import { randomBytes, randomInt } from "crypto";
import {
  CURRENCY_DECIMALS, Currency, SessionUser, Role, ServiceType, ShipmentStatus,
} from "@wasel/shared";
import {
  AuditEntry, calculateFee, CURRENCIES, domainErr as err, hashPassword,
  InternalShipment, isLegacyPasswordHash, isValidMinor, NotificationLog,
  Proof, requireRole, ROLES, SERVICE_TYPES, settlementTotals, sha256,
  signPayload, TransitionInput, uid, User, validateTransition,
  validateWebhookUrl, verifyPassword,
} from "./domain";
import { createRepositoryFromEnv } from "./postgres-repository";
import { PLATFORM, Repository, TenantContext } from "./repository";
import { defaultPriceRules, PLATFORM_TENANT } from "./store";

export interface CreateShipmentInput {
  merchantId?: string; externalOrderId?: string; recipientName: string; recipientPhone: string;
  city: string; area?: string; landmark?: string; notes?: string; lat?: number; lng?: number;
  zone?: string; weightKg?: number; serviceType?: ServiceType;
  codMinor?: number; currency?: Currency; idempotencyKey?: string;
}

/** Tenant context for repository calls: platform admin sees all tenants
 *  (as before); everyone else is scoped to their own tenant, in SQL and
 *  in the row-level-security settings. */
const ctxOf = (user: SessionUser): TenantContext =>
  user.role === "platform_admin" ? PLATFORM : { tenantId: user.tenantId };

/** Scrypt hash of a random throwaway password, computed once at boot.
 *  Login verifies against it when the email is unknown (timing parity). */
const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(18).toString("hex"));

@Injectable()
export class DeliveryService implements OnModuleInit {
  repo: Repository;

  constructor(@Optional() repo?: Repository) {
    this.repo = repo ?? createRepositoryFromEnv();
  }
  private log = new Logger("DeliveryService");
  /** Nest boot: migrations (Postgres mode), then admin bootstrap from env.
   *  No demo data is ever seeded. */
  async onModuleInit(): Promise<void> {
    await this.repo.init();
    await this.bootstrapAdmin();
  }

  /**
   * Create/promote the platform admin from ADMIN_EMAIL + ADMIN_PASSWORD.
   * Idempotent: an existing account keeps its password (a password changed
   * in-app is never reset by a restart/redeploy in Postgres mode; in
   * in-memory mode state resets, so the env password applies again).
   * Env unset + no users = fail closed: no login works, warning logged.
   */
  async bootstrapAdmin(env: NodeJS.ProcessEnv = process.env): Promise<void> {
    const email = env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = env.ADMIN_PASSWORD;
    if (!email || !password) {
      const users = await this.repo.listUsers(PLATFORM);
      if (!users.length)
        this.log.warn("ADMIN_EMAIL/ADMIN_PASSWORD not set and no users exist: " +
          "login is disabled (fail closed). Set both env vars and restart.");
      return;
    }
    if (!(await this.repo.getTenant(PLATFORM, PLATFORM_TENANT.id)))
      await this.repo.insertTenant(PLATFORM, PLATFORM_TENANT);
    const existing = await this.repo.getUserByEmail(PLATFORM, email);
    if (existing) {
      if (existing.role !== "platform_admin") {
        existing.role = "platform_admin";
        await this.repo.updateUser(PLATFORM, existing);
        this.log.log("Existing ADMIN_EMAIL account promoted to platform admin (password unchanged).");
      }
      return;
    }
    await this.repo.insertUser(PLATFORM, {
      id: uid("u"), tenantId: PLATFORM_TENANT.id, tenantName: PLATFORM_TENANT.name,
      name: env.ADMIN_NAME?.trim() || "Platform Admin", email,
      role: "platform_admin", branch: PLATFORM_TENANT.branch,
      passwordHash: hashPassword(password),
    });
    this.log.log("Platform admin bootstrapped from ADMIN_EMAIL/ADMIN_PASSWORD.");
  }
  storageLabel(): string { return this.repo.storageLabel; }

  // ---------- auth ----------
  /** Simple per-account lockout: 10 consecutive failures lock for 5 minutes. */
  private loginFailures = new Map<string, { count: number; lockedUntil: number }>();
  private checkLockout(key: string): void {
    const rec = this.loginFailures.get(key);
    if (rec && rec.lockedUntil > Date.now())
      throw err(429, "Too many failed attempts. Try again in a few minutes.");
  }
  private recordFailure(key: string): void {
    // Bound the map: attacker-chosen emails must not grow it without limit.
    if (this.loginFailures.size > 5000) {
      const now = Date.now();
      for (const [k, v] of this.loginFailures)
        if (v.lockedUntil <= now) this.loginFailures.delete(k);
      if (this.loginFailures.size > 5000) this.loginFailures.clear();
    }
    const rec = this.loginFailures.get(key) ?? { count: 0, lockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= 10) { rec.lockedUntil = Date.now() + 5 * 60_000; rec.count = 0; }
    this.loginFailures.set(key, rec);
  }
  async login(email: string, password: string) {
    const key = email.trim().toLowerCase();
    this.checkLockout(key);
    const user = await this.repo.getUserByEmail(PLATFORM, key);
    // Verify against a dummy hash for unknown emails so response timing
    // does not reveal whether the account exists.
    if (!user) verifyPassword(password, DUMMY_PASSWORD_HASH);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      this.recordFailure(key);
      throw err(401, "Invalid email or password");
    }
    if (user.active === false) throw err(403, "This account is deactivated. Contact your dispatcher.");
    this.loginFailures.delete(key);
    user.lastActivityAt = new Date().toISOString();
    await this.repo.updateUser(PLATFORM, user);
    if (isLegacyPasswordHash(user.passwordHash)) {
      user.passwordHash = hashPassword(password);
      await this.repo.updateUser(PLATFORM, user);
    }
    const token = randomBytes(24).toString("hex");
    await this.repo.insertSession(PLATFORM, sha256(token), user.id, user.tenantId);
    const { passwordHash: _p, ...safe } = user;
    return { token, user: safe };
  }
  /** Change own password. Other sessions are revoked; the current one stays. */
  async changePassword(
    user: SessionUser, currentToken: string | undefined,
    currentPassword: string, newPassword: string, confirmPassword: string,
  ) {
    if (!newPassword || newPassword.length < 8)
      throw err(422, "New password must be at least 8 characters");
    if (newPassword !== confirmPassword)
      throw err(422, "New password and confirmation do not match");
    if (newPassword === currentPassword)
      throw err(422, "New password must differ from the current password");
    this.checkLockout(`change:${user.id}`);
    const record = await this.repo.getUser(PLATFORM, user.id);
    if (!record || !verifyPassword(currentPassword ?? "", record.passwordHash)) {
      this.recordFailure(`change:${user.id}`);
      throw err(401, "Current password is incorrect");
    }
    this.loginFailures.delete(`change:${user.id}`);
    record.passwordHash = hashPassword(newPassword);
    await this.repo.updateUser(PLATFORM, record);
    const keep = currentToken
      ? sha256(currentToken.replace(/^Bearer\s+/i, "")) : undefined;
    await this.repo.deleteSessionsForUser(PLATFORM, user.id, keep);
    return { ok: true };
  }
  async authenticate(token?: string, apiKey?: string): Promise<SessionUser> {
    if (apiKey) {
      const key = await this.repo.getApiKeyByHash(PLATFORM, sha256(apiKey));
      if (!key || key.revoked) throw err(401, "Invalid API key");
      const merchant = await this.repo.getMerchant(PLATFORM, key.merchantId);
      const tenant = await this.repo.getTenant(PLATFORM, key.tenantId);
      if (!merchant || !tenant || merchant.tenantId !== key.tenantId)
        throw err(401, "Invalid API key");
      return { id: `apikey:${key.id}`, tenantId: key.tenantId, tenantName: tenant.name, name: merchant.name + " (API)", email: merchant.contact, role: "merchant", merchantId: key.merchantId };
    }
    const userId = token
      ? await this.repo.getSessionUserId(PLATFORM, sha256(token.replace(/^Bearer /, "")))
      : undefined;
    const user = userId ? await this.repo.getUser(PLATFORM, userId) : undefined;
    if (!user) throw err(401, "Login required");
    if (user.active === false) throw err(403, "This account is deactivated. Contact your dispatcher.");
    const { passwordHash: _p, ...safe } = user;
    return safe;
  }

  // ---------- tenant-scoped access ----------
  private async visibleShipments(user: SessionUser): Promise<InternalShipment[]> {
    let rows = await this.repo.listShipments(ctxOf(user));
    if (user.role !== "platform_admin") rows = rows.filter((s) => s.tenantId === user.tenantId);
    if (user.role === "merchant") rows = rows.filter((s) => s.merchantId === user.merchantId);
    if (user.role === "driver") rows = rows.filter((s) => s.driverId === user.id);
    return rows;
  }
  private async getShipment(user: SessionUser, id: string): Promise<InternalShipment> {
    const s = await this.repo.getShipment(ctxOf(user), id);
    // Cross-tenant / other-merchant / other-driver access looks like "not found".
    if (!s || s.tenantId !== user.tenantId && user.role !== "platform_admin"
      || user.role === "merchant" && s.merchantId !== user.merchantId
      || user.role === "driver" && s.driverId !== user.id)
      throw err(404, "Shipment not found");
    return s;
  }
  private auditEntry(user: SessionUser, action: string, record: string): AuditEntry {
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
    user: SessionUser, s: InternalShipment, from: ShipmentStatus | null,
    to: ShipmentStatus, reason?: string, clientEventId?: string,
  ) {
    return {
      id: uid("ev"), tenantId: s.tenantId, shipmentId: s.id, from, to,
      actorId: user.id, actorName: user.name, reason, clientEventId,
      createdAt: new Date().toISOString(),
    };
  }

  async listShipments(user: SessionUser, q: Record<string, string | undefined>) {
    let rows = (await this.visibleShipments(user)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (q.status) rows = rows.filter((s) => s.status === q.status);
    if (q.zone) rows = rows.filter((s) => s.zone === q.zone);
    if (q.driverId) rows = rows.filter((s) => s.driverId === q.driverId);
    if (q.date) rows = rows.filter((s) => s.createdAt.startsWith(q.date!));
    if (q.search) rows = rows.filter((s) => (s.trackingNumber + s.recipientName + s.city).toLowerCase().includes(q.search!.toLowerCase()));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(q.limit ?? 50)) || 50));
    const cursorAt = q.cursor ? rows.findIndex((s) => s.id === q.cursor) : -1;
    // An unknown cursor is the end of the list, not a restart from page 1
    // (which would re-deliver rows the client already saw).
    const start = q.cursor ? (cursorAt >= 0 ? cursorAt + 1 : rows.length) : 0;
    const page = rows.slice(start, start + limit);
    return { items: page.map(publicShipment), nextCursor: start + limit < rows.length ? page[page.length - 1]?.id : null, total: rows.length };
  }
  async shipmentDetail(user: SessionUser, id: string) {
    const s = await this.getShipment(user, id);
    return { ...publicShipment(s), proofCode: user.role === "driver" ? undefined : s.proofCode,
      events: await this.repo.listEvents(ctxOf(user), id) };
  }

  /** Merchant for an action: own merchant for merchant users, the requested
   *  one, or the only merchant in scope. Never a hard-coded demo merchant. */
  private async resolveMerchantId(user: SessionUser, requested?: string): Promise<string> {
    if (user.role === "merchant") return user.merchantId!;
    if (requested) return requested;
    const merchants = (await this.repo.listMerchants(ctxOf(user)))
      .filter((m) => user.role === "platform_admin" || m.tenantId === user.tenantId);
    if (merchants.length === 1) return merchants[0]!.id;
    throw err(422, merchants.length
      ? "merchantId is required (more than one merchant exists)"
      : "No merchant exists yet — create a merchant first");
  }
  async merchants(user: SessionUser) {
    return (await this.repo.listMerchants(ctxOf(user)))
      .filter((m) => user.role === "platform_admin" || m.tenantId === user.tenantId
        || m.id === user.merchantId);
  }
  async createMerchant(user: SessionUser, name: string, contact = "", tenantId?: string) {
    requireRole(user, ["company_owner", "platform_admin"]);
    if (!name?.trim()) throw err(422, "Merchant name is required");
    const tid = user.role === "platform_admin" ? (tenantId ?? user.tenantId) : user.tenantId;
    const tenant = await this.repo.getTenant(PLATFORM, tid);
    if (!tenant || tenant.id === PLATFORM_TENANT.id)
      throw err(422, "Create a company first, then add its merchants");
    const merchant = { id: uid("m"), tenantId: tid, name: name.trim(), contact: contact.trim() };
    await this.repo.insertMerchant(PLATFORM, merchant);
    return merchant;
  }

  async createShipment(user: SessionUser, input: CreateShipmentInput) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    if (!input || typeof input.recipientName !== "string" || !input.recipientName.trim()
      || typeof input.recipientPhone !== "string" || !input.recipientPhone.trim()
      || typeof input.city !== "string" || !input.city.trim())
      throw err(422, "recipientName, recipientPhone and city are required");
    if (input.currency !== undefined && !CURRENCIES.includes(input.currency))
      throw err(422, `currency must be one of ${CURRENCIES.join(", ")}`);
    if (input.serviceType !== undefined && !SERVICE_TYPES.includes(input.serviceType))
      throw err(422, `serviceType must be one of ${SERVICE_TYPES.join(", ")}`);
    if (input.codMinor !== undefined && !isValidMinor(input.codMinor))
      throw err(422, "codMinor must be a non-negative integer (minor units)");
    if (input.weightKg !== undefined
      && (!Number.isFinite(input.weightKg) || input.weightKg <= 0 || input.weightKg > 1000))
      throw err(422, "weightKg must be between 0 and 1000");
    if ((input.lat !== undefined && (!Number.isFinite(input.lat) || Math.abs(input.lat) > 90))
      || (input.lng !== undefined && (!Number.isFinite(input.lng) || Math.abs(input.lng) > 180)))
      throw err(422, "lat/lng out of range");
    const merchantId = await this.resolveMerchantId(user, input.merchantId);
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
      proofCode: String(randomInt(1000, 10000)), settled: false,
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

  async importCsv(user: SessionUser, csv: string) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    if (typeof csv !== "string" || csv.length > 1_000_000)
      throw err(422, "CSV is too large (1 MB max)");
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw err(422, "CSV needs a header row and at least one data row");
    if (lines.length > 1001) throw err(422, "CSV import is limited to 1000 rows at a time");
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

  async updateShipment(user: SessionUser, id: string, patch: Partial<CreateShipmentInput>) {
    requireRole(user, ["company_owner", "dispatcher", "merchant"]);
    const s = await this.getShipment(user, id);
    if (!["created", "assigned"].includes(s.status))
      throw err(422, `Shipment can only be edited while created/assigned (now ${s.status})`);
    for (const k of ["recipientName", "recipientPhone", "city", "area", "landmark", "notes"] as const) {
      if (patch[k] === undefined) continue;
      if (typeof patch[k] !== "string") throw err(422, `${k} must be a string`);
      (s as unknown as Record<string, unknown>)[k] = patch[k];
    }
    s.version += 1; s.updatedAt = new Date().toISOString();
    await this.repo.updateShipment(ctxOf(user), s);
    return publicShipment(s);
  }

  async transition(user: SessionUser, id: string, input: TransitionInput) {
    const s = await this.getShipment(user, id);
    if (user.role === "merchant" && input.to !== "cancelled") throw err(403, "Merchants can only cancel");
    if (user.role === "accountant") throw err(403, "Accountants do not change shipment status");
    return publicShipment(await this.applyTransition(user, s, input));
  }

  async applyTransition(
    user: SessionUser, s: InternalShipment, input: TransitionInput,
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

  async assign(user: SessionUser, shipmentIds: string[], driverId: string) {
    requireRole(user, ["company_owner", "dispatcher"]);
    if (!Array.isArray(shipmentIds) || shipmentIds.length > 200)
      throw err(422, "shipmentIds must be an array of at most 200 ids");
    const driver = await this.repo.getUser(ctxOf(user), driverId);
    if (!driver || driver.role !== "driver" || (user.role !== "platform_admin" && driver.tenantId !== user.tenantId))
      throw err(422, "Unknown driver for this company");
    if (driver.active === false) throw err(422, `${driver.name} is deactivated and cannot be assigned shipments`);
    const results = [];
    for (const id of shipmentIds) {
      try {
        const s = await this.getShipment(user, id);
        if (s.tenantId !== driver.tenantId)
          throw err(422, "Shipment belongs to a different company than the driver");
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

  async board(user: SessionUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = await this.visibleShipments(user);
    const count = (st: ShipmentStatus) => rows.filter((s) => s.status === st).length;
    const delivered = count("delivered");
    const onRoad = count("out_for_delivery") + count("picked_up") + count("at_hub");
    const waiting = count("created") + count("assigned");
    const unassigned = rows.filter((s) => s.status === "created");
    const failed = rows.filter((s) => s.status === "failed_attempt");
    const handovers = (await this.repo.listHandovers(ctxOf(user)))
      .filter((h) => h.status === "pending" && (user.role === "platform_admin" || h.tenantId === user.tenantId));
    return {
      tenantName: user.tenantName, branch: user.branch, total: rows.length,
      delivered, onRoad, waiting, failed: failed.length,
      needsYou: [
        ...(unassigned.length ? [{ kind: "unassigned", count: unassigned.length, title: "Unassigned parcels", detail: [...new Set(unassigned.map((s) => s.city))].join(" · "), action: "Assign" }] : []),
        ...failed.slice(0, 3).map((s) => ({ kind: "failed", shipmentId: s.id, count: s.attempts, title: s.recipientName, detail: `${s.city} · ${s.driverName ?? ""}`, action: "No answer / retry" })),
        ...handovers.map((h) => ({ kind: "handover", handoverId: h.id, count: 0, title: "Cash handover", detail: `${h.driverName} · expected ${h.expectedMinor / 10 ** CURRENCY_DECIMALS[h.currency]} ${h.currency}`, action: "Approve" })),
      ],
      conflicts: (await this.repo.listSyncConflicts(ctxOf(user)))
        .filter((c) => user.role === "platform_admin" || c.tenantId === user.tenantId),
    };
  }

  // ---------- driver management ----------
  /** Read: platform admin / owner / dispatcher / accountant (read-only).
   *  Manage (create/edit/deactivate/reset/assign): admin / owner / dispatcher.
   *  Driver and merchant roles have no access to driver management. */
  private requireDriverRead(user: SessionUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
  }
  private requireDriverManage(user: SessionUser) {
    requireRole(user, ["company_owner", "dispatcher"]);
  }
  private async scopedDriver(user: SessionUser, id: string): Promise<User> {
    const d = await this.repo.getUser(PLATFORM, id);
    if (!d || d.role !== "driver"
      || (user.role !== "platform_admin" && d.tenantId !== user.tenantId))
      throw err(404, "Driver not found");
    return d;
  }
  private driverRow(
    d: User, shipments: InternalShipment[],
    collections: { driverId: string; amountMinor: number; currency: Currency; handoverId?: string; createdAt: string }[],
    events: { actorId: string; createdAt: string }[],
  ) {
    const mine = shipments.filter((x) => x.driverId === d.id);
    const today = new Date().toISOString().slice(0, 10);
    const activeStops = mine.filter((x) =>
      ["assigned", "picked_up", "at_hub", "out_for_delivery"].includes(x.status)).length;
    const deliveredToday = mine.filter((x) => x.status === "delivered" && x.updatedAt.startsWith(today)).length;
    const failedToday = mine.filter((x) => x.status === "failed_attempt" && x.updatedAt.startsWith(today)).length;
    const totalDelivered = mine.filter((x) => x.status === "delivered").length;
    const totalFailed = mine.filter((x) => ["failed_attempt", "returned"].includes(x.status)).length;
    const lastActivityAt = [d.lastActivityAt,
      ...events.filter((e) => e.actorId === d.id).map((e) => e.createdAt),
      ...collections.filter((c) => c.driverId === d.id).map((c) => c.createdAt),
    ].filter(Boolean).sort().at(-1);
    return {
      id: d.id, name: d.name, email: d.email, phone: d.phone ?? "",
      zone: d.zone ?? "", vehicle: d.vehicle ?? "", plate: d.plate ?? "",
      active: d.active !== false, tenantId: d.tenantId, tenantName: d.tenantName,
      branch: d.branch ?? "", lastActivityAt: lastActivityAt ?? null,
      activeStops, assignedToday: activeStops, deliveredToday, failedToday,
      stopsToday: activeStops + deliveredToday + failedToday,
      totalDelivered, totalFailed,
      attempts: mine.reduce((a, x) => a + x.attempts, 0),
      successRate: totalDelivered + totalFailed
        ? Math.round((totalDelivered / (totalDelivered + totalFailed)) * 100) : 100,
      cashHeld: sumByCurrency(collections.filter((c) => c.driverId === d.id && !c.handoverId)),
    };
  }
  async drivers(user: SessionUser, q: Record<string, string | undefined> = {}) {
    this.requireDriverRead(user);
    const shipments = await this.repo.listShipments(ctxOf(user));
    const collections = await this.repo.listCollections(ctxOf(user));
    const events = await this.repo.listEvents(ctxOf(user));
    let rows = (await this.repo.listUsers(ctxOf(user)))
      .filter((u) => u.role === "driver"
        && (user.role === "platform_admin" || u.tenantId === user.tenantId))
      .map((d) => this.driverRow(d, shipments, collections, events));
    if (q.tenantId) rows = rows.filter((r) => r.tenantId === q.tenantId);
    if (q.status === "active") rows = rows.filter((r) => r.active);
    if (q.status === "inactive") rows = rows.filter((r) => !r.active);
    if (q.zone) rows = rows.filter((r) => r.zone === q.zone);
    if (q.search) {
      const needle = q.search.toLowerCase();
      rows = rows.filter((r) => (r.name + r.email + r.phone + r.zone + r.vehicle + r.plate + r.tenantName)
        .toLowerCase().includes(needle));
    }
    return rows.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  }
  async createDriver(user: SessionUser, input: {
    name: string; email: string; phone: string; password: string;
    zone?: string; vehicle?: string; plate?: string; tenantId?: string;
  }) {
    this.requireDriverManage(user);
    if (!input.name?.trim()) throw err(422, "Driver name is required");
    const email = input.email?.trim().toLowerCase() ?? "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(422, "A valid driver email is required");
    if (!input.phone?.trim() || input.phone.trim().length < 7) throw err(422, "Driver phone is required");
    if (!input.password || input.password.length < 8)
      throw err(422, "Initial password must be at least 8 characters");
    if (await this.repo.getUserByEmail(PLATFORM, email)) throw err(422, "Email already in use");
    const tid = user.role === "platform_admin" ? input.tenantId : user.tenantId;
    if (!tid) throw err(422, "Choose the company this driver belongs to");
    const tenant = await this.repo.getTenant(PLATFORM, tid);
    if (!tenant || tenant.id === PLATFORM_TENANT.id)
      throw err(422, "Create a company first, then add its drivers");
    const d: User = {
      id: uid("u"), tenantId: tid, tenantName: tenant.name, name: input.name.trim(),
      email, role: "driver", branch: tenant.branch,
      phone: input.phone.trim(), zone: input.zone?.trim() || undefined,
      vehicle: input.vehicle?.trim() || undefined, plate: input.plate?.trim() || undefined,
      active: true, passwordHash: hashPassword(input.password),
    };
    await this.repo.insertUser(PLATFORM, d);
    await this.repo.insertAudit(ctxOf(user), this.auditEntry(user, "driver.create", d.email));
    return this.driverRow(d, [], [], []);
  }
  async driverDetail(user: SessionUser, id: string) {
    this.requireDriverRead(user);
    const d = await this.scopedDriver(user, id);
    const shipments = (await this.repo.listShipments(ctxOf(user)))
      .filter((x) => x.tenantId === d.tenantId);
    const collections = await this.repo.listCollections(ctxOf(user));
    const events = await this.repo.listEvents(ctxOf(user));
    const mine = shipments.filter((x) => x.driverId === d.id);
    const failureReasons: Record<string, number> = {};
    const myIds = new Set(mine.map((x) => x.id));
    for (const e of events)
      if (e.to === "failed_attempt" && e.reason && myIds.has(e.shipmentId))
        failureReasons[e.reason] = (failureReasons[e.reason] ?? 0) + 1;
    return {
      ...this.driverRow(d, shipments, collections, events),
      canManage: user.role !== "accountant",
      stops: mine
        .filter((x) => ["assigned", "picked_up", "at_hub", "out_for_delivery", "failed_attempt"].includes(x.status))
        .sort((a, b) => a.stopOrder - b.stopOrder || a.createdAt.localeCompare(b.createdAt))
        .map(publicShipment),
      history: [...mine].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 30).map(publicShipment),
      failureReasons,
      handovers: (await this.repo.listHandovers(ctxOf(user)))
        .filter((h) => h.driverId === d.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      unassigned: shipments
        .filter((x) => x.status === "created" && !x.driverId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .slice(0, 50).map(publicShipment),
    };
  }
  async updateDriver(user: SessionUser, id: string, patch: {
    name?: string; email?: string; phone?: string; zone?: string; vehicle?: string; plate?: string;
  }) {
    this.requireDriverManage(user);
    const d = await this.scopedDriver(user, id);
    if (patch.name !== undefined) {
      if (!patch.name.trim()) throw err(422, "Driver name is required");
      d.name = patch.name.trim();
    }
    if (patch.email !== undefined) {
      const email = patch.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(422, "A valid driver email is required");
      const existing = await this.repo.getUserByEmail(PLATFORM, email);
      if (existing && existing.id !== d.id) throw err(422, "Email already in use");
      d.email = email;
    }
    if (patch.phone !== undefined) {
      if (patch.phone.trim().length < 7) throw err(422, "Driver phone is required");
      d.phone = patch.phone.trim();
    }
    if (patch.zone !== undefined) d.zone = patch.zone.trim() || undefined;
    if (patch.vehicle !== undefined) d.vehicle = patch.vehicle.trim() || undefined;
    if (patch.plate !== undefined) d.plate = patch.plate.trim() || undefined;
    await this.repo.updateUser(PLATFORM, d);
    // Keep denormalised driverName on open shipments in sync.
    for (const x of await this.repo.listShipments(ctxOf(user)))
      if (x.driverId === d.id && x.driverName !== d.name) {
        x.driverName = d.name;
        await this.repo.updateShipment(ctxOf(user), x);
      }
    await this.repo.insertAudit(ctxOf(user), this.auditEntry(user, "driver.update", d.email));
    return this.driverDetail(user, d.id);
  }
  /** Deactivate: blocks login + assignment, revokes sessions, and returns
   *  not-yet-picked-up (assigned) parcels to the unassigned pool. Parcels
   *  already with the driver (picked up / out / failed) stay assigned and
   *  are reported so dispatch can reassign them deliberately. */
  async setDriverActive(user: SessionUser, id: string, active: boolean) {
    this.requireDriverManage(user);
    const d = await this.scopedDriver(user, id);
    d.active = active;
    await this.repo.updateUser(PLATFORM, d);
    let unassignedCount = 0; let stillWithDriver = 0;
    if (!active) {
      await this.repo.deleteSessionsForUser(PLATFORM, d.id);
      for (const x of await this.repo.listShipments(ctxOf(user))) {
        if (x.driverId !== d.id) continue;
        if (x.status === "assigned") {
          x.status = "created"; x.driverId = undefined; x.driverName = undefined;
          x.version += 1; x.updatedAt = new Date().toISOString();
          await this.repo.saveShipmentChange(ctxOf(user), {
            shipment: x,
            event: this.eventFor(user, x, "assigned", "created", `${d.name} deactivated; returned to unassigned pool`),
            notifications: this.notificationsFor(x, `${x.trackingNumber} returned to the unassigned pool (${d.name} deactivated).`),
          });
          unassignedCount += 1;
        } else if (["picked_up", "at_hub", "out_for_delivery", "failed_attempt"].includes(x.status)) {
          stillWithDriver += 1;
        }
      }
    }
    await this.repo.insertAudit(ctxOf(user),
      this.auditEntry(user, active ? "driver.activate" : "driver.deactivate", d.email));
    return { ...(await this.driverDetail(user, d.id)), unassignedCount, stillWithDriver };
  }
  async resetDriverPassword(user: SessionUser, id: string, newPassword: string) {
    this.requireDriverManage(user);
    const d = await this.scopedDriver(user, id);
    if (!newPassword || newPassword.length < 8)
      throw err(422, "New password must be at least 8 characters");
    d.passwordHash = hashPassword(newPassword);
    await this.repo.updateUser(PLATFORM, d);
    await this.repo.deleteSessionsForUser(PLATFORM, d.id);
    await this.repo.insertAudit(ctxOf(user), this.auditEntry(user, "driver.password_reset", d.email));
    return { ok: true, note: "Password reset. All driver sessions were signed out." };
  }
  async assignToDriver(user: SessionUser, id: string, shipmentIds: string[]) {
    this.requireDriverManage(user);
    await this.scopedDriver(user, id);
    if (!shipmentIds?.length) throw err(422, "Select at least one shipment");
    return this.assign(user, shipmentIds, id);
  }
  async unassignFromDriver(user: SessionUser, id: string, shipmentId: string) {
    this.requireDriverManage(user);
    const d = await this.scopedDriver(user, id);
    const x = await this.getShipment(user, shipmentId);
    if (x.driverId !== d.id) throw err(422, "Shipment is not assigned to this driver");
    if (!["assigned", "failed_attempt"].includes(x.status))
      throw err(422, `Cannot remove a ${x.status} stop — the parcel is already with the driver`);
    const from = x.status;
    if (x.status === "assigned") x.status = "created";
    x.driverId = undefined; x.driverName = undefined;
    x.version += 1; x.updatedAt = new Date().toISOString();
    await this.repo.saveShipmentChange(ctxOf(user), {
      shipment: x,
      event: this.eventFor(user, x, from, x.status, `Removed from ${d.name} by dispatch`),
      notifications: this.notificationsFor(x, `${x.trackingNumber} removed from ${d.name}.`),
    });
    return publicShipment(x);
  }

  async driverStops(user: SessionUser) {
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
  async sync(user: SessionUser, actions: (TransitionInput & { clientEventId: string; shipmentId: string; baseVersion?: number })[]) {
    requireRole(user, ["driver", "dispatcher", "company_owner"]);
    if (!Array.isArray(actions) || actions.length > 200)
      throw err(422, "actions must be an array of at most 200 queued actions");
    const results = [];
    for (const a of actions) {
      if (!a?.clientEventId || !a?.shipmentId || !a?.to) {
        results.push({ clientEventId: a?.clientEventId ?? "", status: "rejected", error: "Queued action is missing clientEventId, shipmentId or to" });
        continue;
      }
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
      driverPhone: s.driverId
        ? (await this.repo.getUser(PLATFORM, s.driverId))?.phone : undefined,
      deliveryCode: s.status === "out_for_delivery" ? s.proofCode : undefined,
      events,
    };
  }
  async changeTime(token: string, note: string) {
    const s = await this.repo.findShipmentByToken(PLATFORM, token);
    if (!s) throw err(404, "Tracking link not found");
    await this.repo.insertChangeTimeRequest(PLATFORM, {
      id: uid("ctr"), tenantId: s.tenantId, shipmentId: s.id,
      note: (typeof note === "string" ? note.trim().slice(0, 500) : "") || "Recipient asked to change delivery time",
      createdAt: new Date().toISOString(),
    }, this.notificationsFor(s, `${s.trackingNumber}: recipient requested a time change.`));
    return { ok: true };
  }

  // ---------- money ----------
  async handovers(user: SessionUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant", "driver"]);
    return (await this.repo.listHandovers(ctxOf(user)))
      .filter((h) => user.role === "platform_admin" || h.tenantId === user.tenantId)
      .filter((h) => user.role !== "driver" || h.driverId === user.id);
  }
  async createHandover(user: SessionUser, driverId: string, currency: Currency) {
    requireRole(user, ["driver", "accountant", "company_owner", "dispatcher"]);
    if (!CURRENCIES.includes(currency)) throw err(422, `currency must be one of ${CURRENCIES.join(", ")}`);
    const id = user.role === "driver" ? user.id : driverId;
    const driver = await this.repo.getUser(PLATFORM, id);
    if (!driver || driver.role !== "driver"
      || (user.role !== "platform_admin" && driver.tenantId !== user.tenantId))
      throw err(422, "Unknown driver");
    const cols = (await this.repo.listCollections(ctxOf(user)))
      .filter((c) => c.driverId === id && c.currency === currency && !c.handoverId);
    const h = {
      id: uid("hov"), tenantId: driver.tenantId, driverId: id, driverName: driver.name,
      date: new Date().toISOString().slice(0, 10), currency,
      expectedMinor: cols.reduce((a, c) => a + c.amountMinor, 0),
      status: "pending" as const, createdAt: new Date().toISOString(),
    };
    await this.repo.insertHandover(ctxOf(user), h, cols.map((c) => c.id));
    return h;
  }
  async approveHandover(user: SessionUser, id: string, receivedMinor: number, approve = true) {
    requireRole(user, ["accountant", "company_owner"]);
    if (!isValidMinor(receivedMinor))
      throw err(422, "receivedMinor must be a non-negative integer (minor units)");
    const h = await this.repo.getHandover(ctxOf(user), id);
    // Cross-tenant handover looks like "not found" (the in-memory
    // repository does not apply the tenant context itself).
    if (!h || (user.role !== "platform_admin" && h.tenantId !== user.tenantId))
      throw err(404, "Handover not found");
    if (h.status !== "pending") throw err(422, "Handover already decided");
    h.receivedMinor = receivedMinor;
    h.differenceMinor = receivedMinor - h.expectedMinor;
    h.status = approve ? "approved" : "rejected";
    h.approverName = user.name;
    await this.repo.updateHandover(ctxOf(user), h, this.auditEntry(user, `handover.${h.status}`, h.id));
    return h;
  }
  async settlements(user: SessionUser) {
    if (user.role === "driver") return [];
    return (await this.repo.listSettlements(ctxOf(user)))
      .filter((s) => user.role === "platform_admin"
        || (user.role === "merchant" ? s.merchantId === user.merchantId : s.tenantId === user.tenantId));
  }
  async createSettlement(user: SessionUser, merchantId: string, currency: Currency) {
    requireRole(user, ["accountant", "company_owner"]);
    if (!CURRENCIES.includes(currency)) throw err(422, `currency must be one of ${CURRENCIES.join(", ")}`);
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
  /** Merchant for integrations: must exist and belong to the caller's
   *  tenant (platform admin excepted). Without this, an owner could mint
   *  an API key / webhook for another company's merchant. */
  private async integrationMerchant(user: SessionUser, requestedMerchantId?: string) {
    const merchantId = await this.resolveMerchantId(user, requestedMerchantId);
    const merchant = await this.repo.getMerchant(PLATFORM, merchantId);
    if (!merchant || (user.role !== "platform_admin" && merchant.tenantId !== user.tenantId))
      throw err(422, "Unknown merchant for this company");
    return merchant;
  }
  async createApiKey(user: SessionUser, label: string, requestedMerchantId?: string) {
    requireRole(user, ["merchant", "company_owner", "platform_admin"]);
    const merchant = await this.integrationMerchant(user, requestedMerchantId);
    const merchantId = merchant.id;
    const raw = "wasel_live_" + randomBytes(18).toString("hex");
    const key = { id: uid("key"), tenantId: merchant.tenantId, merchantId, label: label || "API key", keyHash: sha256(raw), prefix: raw.slice(0, 14), createdAt: new Date().toISOString(), revoked: false };
    await this.repo.insertApiKey(ctxOf(user), key);
    return { id: key.id, label: key.label, prefix: key.prefix, apiKey: raw, note: "Shown once. Only a hash is stored." };
  }
  async listApiKeys(user: SessionUser) {
    requireRole(user, ["merchant", "company_owner", "platform_admin"]);
    return (await this.repo.listApiKeys(ctxOf(user)))
      .filter((k) => user.role === "platform_admin" || k.tenantId === user.tenantId)
      .filter((k) => user.role !== "merchant" || k.merchantId === user.merchantId)
      .map(({ keyHash: _h, ...k }) => k);
  }
  async setWebhook(user: SessionUser, url: string, requestedMerchantId?: string) {
    requireRole(user, ["merchant", "company_owner", "platform_admin"]);
    const safeUrl = validateWebhookUrl(url ?? "");
    const merchant = await this.integrationMerchant(user, requestedMerchantId);
    const merchantId = merchant.id;
    const hook = await this.repo.upsertWebhook(ctxOf(user), {
      id: uid("whk"), tenantId: merchant.tenantId, merchantId, url: safeUrl,
      secret: "whsec_" + randomBytes(12).toString("hex"), active: true,
    });
    return { url: hook.url, secret: hook.secret };
  }
  async webhookInfo(user: SessionUser) {
    requireRole(user, ["merchant", "company_owner", "platform_admin"]);
    const merchantId = user.role === "merchant" ? user.merchantId : undefined;
    const inTenant = (tenantId: string) =>
      user.role === "platform_admin" || tenantId === user.tenantId;
    const webhooks = (await this.repo.listWebhooks(ctxOf(user), merchantId))
      .filter((w) => inTenant(w.tenantId));
    const deliveries = await this.repo.listWebhookDeliveries(ctxOf(user));
    return {
      webhooks: webhooks.map((w) => ({ url: w.url, active: w.active })),
      deliveries: deliveries
        .filter((d) => inTenant(d.tenantId))
        .filter((d) => !merchantId || d.merchantId === merchantId).slice(-30).reverse(),
    };
  }
  private async fireWebhooks(s: InternalShipment, event: string) {
    // Fire-and-forget from transitions: a repository failure here must not
    // surface as an unhandled rejection that can take the process down.
    try { await this.fireWebhooksInner(s, event); }
    catch (e) { this.log.warn(`Webhook dispatch failed: ${(e as Error).message}`); }
  }
  private async fireWebhooksInner(s: InternalShipment, event: string) {
    const ctx: TenantContext = { tenantId: s.tenantId };
    for (const hook of (await this.repo.listWebhooks(ctx, s.merchantId)).filter((w) => w.active)) {
      const body = JSON.stringify({ event, trackingNumber: s.trackingNumber, externalOrderId: s.externalOrderId, status: s.status, at: new Date().toISOString() });
      const delivery: import("./domain").WebhookDelivery = { id: uid("whd"), tenantId: s.tenantId, merchantId: s.merchantId, url: hook.url, event, status: "pending", attempts: 1, createdAt: new Date().toISOString() };
      await this.repo.insertWebhookDelivery(ctx, delivery);
      try {
        const res = await fetch(hook.url, {
          method: "POST", headers: { "content-type": "application/json", "x-wasel-signature": signPayload(hook.secret, body) },
          body, redirect: "error", signal: AbortSignal.timeout(3000),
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

  async notifications(user: SessionUser) {
    const ids = new Set((await this.visibleShipments(user)).map((s) => s.id));
    return (await this.repo.listNotifications(ctxOf(user)))
      .filter((n) => ids.has(n.shipmentId)).slice(-60).reverse();
  }
  async reports(user: SessionUser) {
    requireRole(user, ["company_owner", "dispatcher", "accountant"]);
    const rows = await this.visibleShipments(user);
    const delivered = rows.filter((s) => s.status === "delivered").length;
    const failed = rows.filter((s) => s.status === "failed_attempt" || s.status === "returned").length;
    const reasons: Record<string, number> = {};
    for (const e of await this.repo.listEvents(ctxOf(user)))
      if ((user.role === "platform_admin" || e.tenantId === user.tenantId)
        && e.to === "failed_attempt" && e.reason)
        reasons[e.reason] = (reasons[e.reason] ?? 0) + 1;
    const ageing = rows.filter((s) => s.status === "delivered" && !s.settled)
      .map((s) => ({ trackingNumber: s.trackingNumber, merchantName: s.merchantName, codMinor: s.collectedMinor ?? 0, currency: s.currency, days: Math.max(0, Math.floor((Date.now() - Date.parse(s.updatedAt)) / 86400_000)) }));
    const collections = (await this.repo.listCollections(ctxOf(user)))
      .filter((c) => user.role === "platform_admin" || c.tenantId === user.tenantId);
    return {
      successRate: delivered + failed ? Math.round((delivered / (delivered + failed)) * 100) : 100,
      delivered, failed, failureReasons: reasons,
      drivers: await this.drivers(user), codAgeing: ageing,
      // Cash still with drivers: collections not yet handed over.
      unsettledByCurrency: sumByCurrency(collections.filter((c) => !c.handoverId)),
    };
  }
  async tenants(user: SessionUser) {
    requireRole(user, ["platform_admin", "company_owner"]);
    const tenants = (await this.repo.listTenants(ctxOf(user)))
      .filter((t) => user.role === "platform_admin" || t.id === user.tenantId);
    const users = await this.repo.listUsers(ctxOf(user));
    const merchants = await this.repo.listMerchants(ctxOf(user));
    return tenants.map((t) => ({
      ...t,
      staff: users.filter((u) => u.tenantId === t.id).map(({ passwordHash: _p, ...u }) => u),
      merchants: merchants.filter((m) => m.tenantId === t.id),
    }));
  }
  /** Platform admin creates a company plus its owner account and starter
   *  price rules, so the company can operate immediately. */
  async createTenant(
    user: SessionUser,
    input: { name: string; branch?: string; ownerName?: string; ownerEmail?: string; ownerPassword?: string },
  ) {
    requireRole(user, ["platform_admin"]);
    if (!input.name?.trim()) throw err(422, "Company name is required");
    const t = {
      id: uid("t"), name: input.name.trim(), plan: "starter",
      branch: input.branch?.trim() || "Main hub", maxAttempts: 3, brandingColor: "#141433",
    };
    let owner: User | undefined;
    if (input.ownerEmail) {
      const email = input.ownerEmail.trim().toLowerCase();
      if (await this.repo.getUserByEmail(PLATFORM, email))
        throw err(422, "Owner email already in use");
      if (!input.ownerPassword || input.ownerPassword.length < 8)
        throw err(422, "Owner initial password must be at least 8 characters");
      owner = {
        id: uid("u"), tenantId: t.id, tenantName: t.name,
        name: input.ownerName?.trim() || "Company Owner", email,
        role: "company_owner", branch: t.branch,
        passwordHash: hashPassword(input.ownerPassword),
      };
    }
    await this.repo.insertTenant(PLATFORM, t);
    await this.repo.insertPriceRules(PLATFORM, defaultPriceRules(t.id));
    if (owner) await this.repo.insertUser(PLATFORM, owner);
    const { passwordHash: _p, ...safeOwner } = owner ?? ({} as User);
    return { ...t, owner: owner ? safeOwner : undefined };
  }
  /** Create a staff/merchant login with an initial password set by the
   *  inviter (share it privately; the user can change it in-app). */
  async inviteStaff(
    user: SessionUser, name: string, email: string, role: Role,
    password: string, tenantId?: string, merchantId?: string,
    profile: { phone?: string; zone?: string; vehicle?: string; plate?: string } = {},
  ) {
    requireRole(user, ["company_owner", "platform_admin"]);
    if (role === "platform_admin" && user.role !== "platform_admin")
      throw err(403, "Only the platform admin can create platform admins");
    if (!ROLES.includes(role)) throw err(422, `role must be one of ${ROLES.join(", ")}`);
    if (!name?.trim() || !email?.trim()) throw err(422, "Name and email are required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      throw err(422, "A valid email is required");
    if (!password || password.length < 8)
      throw err(422, "Initial password must be at least 8 characters");
    if (await this.repo.getUserByEmail(PLATFORM, email.trim().toLowerCase()))
      throw err(422, "Email already in use");
    const tid = user.role === "platform_admin" ? (tenantId ?? user.tenantId) : user.tenantId;
    const tenant = await this.repo.getTenant(PLATFORM, tid);
    if (!tenant) throw err(422, "Unknown company");
    if (role === "merchant") {
      const merchant = merchantId ? await this.repo.getMerchant(PLATFORM, merchantId) : undefined;
      if (!merchant || merchant.tenantId !== tid)
        throw err(422, "Merchant login needs a merchant of this company");
    }
    const u: User = {
      id: uid("u"), tenantId: tid, tenantName: tenant.name, name: name.trim(),
      email: email.trim().toLowerCase(), role,
      merchantId: role === "merchant" ? merchantId : undefined,
      branch: tenant.branch, passwordHash: hashPassword(password),
      phone: profile.phone?.trim() || undefined,
      zone: profile.zone?.trim() || undefined,
      vehicle: profile.vehicle?.trim() || undefined,
      plate: profile.plate?.trim() || undefined,
      ...(role === "driver" ? { active: true } : {}),
    };
    await this.repo.insertUser(PLATFORM, u);
    const { passwordHash: _p, ...safe } = u;
    return { ...safe, note: "Account created with the initial password you set. Share it privately; the user can change it in Settings." };
  }
  async priceRules(user: SessionUser) {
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
