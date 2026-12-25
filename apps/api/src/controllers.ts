import {
  Body, Controller, Get, Headers, HttpException, Param, Patch, Post, Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { DomainError } from "./domain";
import { DeliveryService } from "./service";

async function wrap<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) {
    if (e instanceof DomainError) throw new HttpException(e.message, e.status);
    throw e;
  }
}

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(private svc: DeliveryService) {}
  @Get("health") health() { return { ok: true, service: "wasel-api", storage: this.svc.storageLabel() }; }
}

@ApiTags("auth")
@Controller("v1/auth")
export class AuthController {
  constructor(private svc: DeliveryService) {}
  @Post("login") login(@Body() b: { email: string; password: string }) {
    return wrap(() => this.svc.login(b.email ?? "", b.password ?? ""));
  }
  @ApiBearerAuth()
  @Get("me") me(@Headers("authorization") auth?: string) {
    return wrap(() => this.svc.authenticate(auth));
  }
  @ApiBearerAuth()
  @Post("change-password")
  changePassword(@Headers("authorization") auth: string,
    @Body() b: { currentPassword: string; newPassword: string; confirmPassword: string }) {
    return wrap(async () => this.svc.changePassword(
      await this.svc.authenticate(auth), auth,
      b.currentPassword ?? "", b.newPassword ?? "", b.confirmPassword ?? ""));
  }
}

@ApiTags("shipments")
@ApiBearerAuth()
@Controller("v1")
export class V1Controller {
  constructor(private svc: DeliveryService) {}
  private user(auth?: string, apiKey?: string) { return this.svc.authenticate(auth, apiKey); }

  @Get("board") board(@Headers("authorization") a?: string) { return wrap(async () => this.svc.board(await this.user(a))); }
  @Get("drivers") drivers(@Headers("authorization") a: string, @Query() q: Record<string, string>) {
    return wrap(async () => this.svc.drivers(await this.user(a), q));
  }
  @Post("drivers") createDriver(@Headers("authorization") a: string, @Body() b: never) {
    return wrap(async () => this.svc.createDriver(await this.user(a), b));
  }
  @Get("drivers/:id") driverDetail(@Headers("authorization") a: string, @Param("id") id: string) {
    return wrap(async () => this.svc.driverDetail(await this.user(a), id));
  }
  @Patch("drivers/:id") updateDriver(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: never) {
    return wrap(async () => this.svc.updateDriver(await this.user(a), id, b));
  }
  @Post("drivers/:id/activate") activateDriver(@Headers("authorization") a: string, @Param("id") id: string) {
    return wrap(async () => this.svc.setDriverActive(await this.user(a), id, true));
  }
  @Post("drivers/:id/deactivate") deactivateDriver(@Headers("authorization") a: string, @Param("id") id: string) {
    return wrap(async () => this.svc.setDriverActive(await this.user(a), id, false));
  }
  @Post("drivers/:id/reset-password") resetDriverPassword(
    @Headers("authorization") a: string, @Param("id") id: string, @Body() b: { newPassword: string }) {
    return wrap(async () => this.svc.resetDriverPassword(await this.user(a), id, b.newPassword ?? ""));
  }
  @Post("drivers/:id/assign") assignToDriver(
    @Headers("authorization") a: string, @Param("id") id: string, @Body() b: { shipmentIds: string[] }) {
    return wrap(async () => this.svc.assignToDriver(await this.user(a), id, b.shipmentIds ?? []));
  }
  @Post("drivers/:id/unassign") unassignFromDriver(
    @Headers("authorization") a: string, @Param("id") id: string, @Body() b: { shipmentId: string }) {
    return wrap(async () => this.svc.unassignFromDriver(await this.user(a), id, b.shipmentId ?? ""));
  }
  @Get("price-rules") priceRules(@Headers("authorization") a?: string) { return wrap(async () => this.svc.priceRules(await this.user(a))); }
  @Get("notifications") notifications(@Headers("authorization") a?: string) { return wrap(async () => this.svc.notifications(await this.user(a))); }
  @Get("reports") reports(@Headers("authorization") a?: string) { return wrap(async () => this.svc.reports(await this.user(a))); }
  @Get("tenants") tenants(@Headers("authorization") a?: string) { return wrap(async () => this.svc.tenants(await this.user(a))); }
  @Post("tenants") createTenant(@Headers("authorization") a: string,
    @Body() b: { name: string; branch?: string; ownerName?: string; ownerEmail?: string; ownerPassword?: string }) {
    return wrap(async () => this.svc.createTenant(await this.user(a), b));
  }
  @Post("tenants/staff") invite(@Headers("authorization") a: string, @Body() b: never) {
    const body = b as { name: string; email: string; role: never; password: string; tenantId?: string; merchantId?: string; phone?: string; zone?: string; vehicle?: string; plate?: string };
    return wrap(async () => this.svc.inviteStaff(
      await this.user(a), body.name, body.email, body.role,
      body.password ?? "", body.tenantId, body.merchantId,
      { phone: body.phone, zone: body.zone, vehicle: body.vehicle, plate: body.plate }));
  }
  @Get("merchants") merchants(@Headers("authorization") a?: string) {
    return wrap(async () => this.svc.merchants(await this.user(a)));
  }
  @Post("merchants") createMerchant(@Headers("authorization") a: string,
    @Body() b: { name: string; contact?: string; tenantId?: string }) {
    return wrap(async () => this.svc.createMerchant(
      await this.user(a), b.name ?? "", b.contact ?? "", b.tenantId));
  }

  @Get("shipments") list(@Headers("authorization") a: string, @Headers("x-api-key") k: string, @Query() q: Record<string, string>) {
    return wrap(async () => this.svc.listShipments(await this.user(a, k), q));
  }
  @Post("shipments") create(@Headers("authorization") a: string, @Headers("x-api-key") k: string, @Body() b: never) {
    return wrap(async () => this.svc.createShipment(await this.user(a, k), b));
  }
  @Post("shipments/import") importCsv(@Headers("authorization") a: string, @Body() b: { csv: string }) {
    return wrap(async () => this.svc.importCsv(await this.user(a), b.csv ?? ""));
  }
  @Get("shipments/:id") detail(@Headers("authorization") a: string, @Param("id") id: string) {
    return wrap(async () => this.svc.shipmentDetail(await this.user(a), id));
  }
  @Patch("shipments/:id") update(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: never) {
    return wrap(async () => this.svc.updateShipment(await this.user(a), id, b));
  }
  @Post("shipments/:id/transitions") transition(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: never) {
    return wrap(async () => this.svc.transition(await this.user(a), id, b));
  }
  @Post("assignments") assign(@Headers("authorization") a: string, @Body() b: { shipmentIds: string[]; driverId: string }) {
    return wrap(async () => this.svc.assign(await this.user(a), b.shipmentIds ?? [], b.driverId));
  }

  @Get("driver/stops") stops(@Headers("authorization") a?: string) { return wrap(async () => this.svc.driverStops(await this.user(a))); }
  @Post("driver/sync") sync(@Headers("authorization") a: string, @Body() b: { actions: never[] }) {
    return wrap(async () => this.svc.sync(await this.user(a), b.actions ?? []));
  }

  @Get("handovers") handovers(@Headers("authorization") a?: string) { return wrap(async () => this.svc.handovers(await this.user(a))); }
  @Post("handovers") createHandover(@Headers("authorization") a: string, @Body() b: { driverId: string; currency: never }) {
    return wrap(async () => this.svc.createHandover(await this.user(a), b.driverId, b.currency ?? "ILS"));
  }
  @Post("handovers/:id/approve") approve(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: { receivedMinor: number; approve?: boolean }) {
    return wrap(async () => this.svc.approveHandover(await this.user(a), id, b.receivedMinor ?? 0, b.approve !== false));
  }
  @Get("settlements") settlements(@Headers("authorization") a?: string) { return wrap(async () => this.svc.settlements(await this.user(a))); }
  @Post("settlements") createSettlement(@Headers("authorization") a: string, @Body() b: { merchantId: string; currency: never }) {
    return wrap(async () => this.svc.createSettlement(await this.user(a), b.merchantId, b.currency ?? "ILS"));
  }

  @Get("merchant/api-keys") apiKeys(@Headers("authorization") a?: string) { return wrap(async () => this.svc.listApiKeys(await this.user(a))); }
  @Post("merchant/api-keys") createApiKey(@Headers("authorization") a: string, @Body() b: { label?: string; merchantId?: string }) {
    return wrap(async () => this.svc.createApiKey(await this.user(a), b.label ?? "", b.merchantId));
  }
  @Get("merchant/webhooks") webhooks(@Headers("authorization") a?: string) { return wrap(async () => this.svc.webhookInfo(await this.user(a))); }
  @Post("merchant/webhooks") setWebhook(@Headers("authorization") a: string, @Body() b: { url: string; merchantId?: string }) {
    return wrap(async () => this.svc.setWebhook(await this.user(a), b.url ?? "", b.merchantId));
  }

  @Post("billing/webhook") billingWebhook() {
    // Lahza subscription billing is not wired yet (pilot = manual invoices).
    // Nothing is marked paid here.
    return { ok: false, stubbed: true, message: "Lahza billing not configured yet; pilot uses manual invoices." };
  }
}

@ApiTags("public tracking")
@Controller("v1/public")
export class PublicController {
  constructor(private svc: DeliveryService) {}
  @Get("track/:token") track(@Param("token") token: string) { return wrap(() => this.svc.publicTrack(token)); }
  @Post("track/:token/change-time") changeTime(@Param("token") token: string, @Body() b: { note?: string }) {
    return wrap(() => this.svc.changeTime(token, b.note ?? ""));
  }
}
