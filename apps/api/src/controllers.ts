import {
  Body, Controller, Get, Headers, HttpException, Param, Patch, Post, Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { DomainError } from "./domain";
import { DeliveryService } from "./service";

function wrap<T>(fn: () => T): T {
  try { return fn(); } catch (e) {
    if (e instanceof DomainError) throw new HttpException(e.message, e.status);
    throw e;
  }
}

@ApiTags("health")
@Controller()
export class HealthController {
  @Get("health") health() { return { ok: true, service: "wasel-api", storage: "in-memory demo (Supabase is the next layer)" }; }
}

@ApiTags("auth")
@Controller("v1/auth")
export class AuthController {
  constructor(private svc: DeliveryService) {}
  @Get("demo-users") demoUsers() { return this.svc.demoUsers(); }
  @Post("login") login(@Body() b: { email: string; password: string }) {
    return wrap(() => this.svc.login(b.email ?? "", b.password ?? ""));
  }
  @ApiBearerAuth()
  @Get("me") me(@Headers("authorization") auth?: string) {
    return wrap(() => this.svc.authenticate(auth));
  }
}

@ApiTags("shipments")
@ApiBearerAuth()
@Controller("v1")
export class V1Controller {
  constructor(private svc: DeliveryService) {}
  private user(auth?: string, apiKey?: string) { return this.svc.authenticate(auth, apiKey); }

  @Get("board") board(@Headers("authorization") a?: string) { return wrap(() => this.svc.board(this.user(a))); }
  @Get("drivers") drivers(@Headers("authorization") a?: string) { return wrap(() => this.svc.drivers(this.user(a))); }
  @Get("price-rules") priceRules(@Headers("authorization") a?: string) { return wrap(() => this.svc.priceRules(this.user(a))); }
  @Get("notifications") notifications(@Headers("authorization") a?: string) { return wrap(() => this.svc.notifications(this.user(a))); }
  @Get("reports") reports(@Headers("authorization") a?: string) { return wrap(() => this.svc.reports(this.user(a))); }
  @Get("tenants") tenants(@Headers("authorization") a?: string) { return wrap(() => this.svc.tenants(this.user(a))); }
  @Post("tenants") createTenant(@Headers("authorization") a: string, @Body() b: { name: string; branch?: string }) {
    return wrap(() => this.svc.createTenant(this.user(a), b.name, b.branch ?? ""));
  }
  @Post("tenants/staff") invite(@Headers("authorization") a: string, @Body() b: never) {
    const body = b as { name: string; email: string; role: never };
    return wrap(() => this.svc.inviteStaff(this.user(a), body.name, body.email, body.role));
  }

  @Get("shipments") list(@Headers("authorization") a: string, @Headers("x-api-key") k: string, @Query() q: Record<string, string>) {
    return wrap(() => this.svc.listShipments(this.user(a, k), q));
  }
  @Post("shipments") create(@Headers("authorization") a: string, @Headers("x-api-key") k: string, @Body() b: never) {
    return wrap(() => this.svc.createShipment(this.user(a, k), b));
  }
  @Post("shipments/import") importCsv(@Headers("authorization") a: string, @Body() b: { csv: string }) {
    return wrap(() => this.svc.importCsv(this.user(a), b.csv ?? ""));
  }
  @Get("shipments/:id") detail(@Headers("authorization") a: string, @Param("id") id: string) {
    return wrap(() => this.svc.shipmentDetail(this.user(a), id));
  }
  @Patch("shipments/:id") update(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: never) {
    return wrap(() => this.svc.updateShipment(this.user(a), id, b));
  }
  @Post("shipments/:id/transitions") transition(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: never) {
    return wrap(() => this.svc.transition(this.user(a), id, b));
  }
  @Post("assignments") assign(@Headers("authorization") a: string, @Body() b: { shipmentIds: string[]; driverId: string }) {
    return wrap(() => this.svc.assign(this.user(a), b.shipmentIds ?? [], b.driverId));
  }

  @Get("driver/stops") stops(@Headers("authorization") a?: string) { return wrap(() => this.svc.driverStops(this.user(a))); }
  @Post("driver/sync") sync(@Headers("authorization") a: string, @Body() b: { actions: never[] }) {
    return wrap(() => this.svc.sync(this.user(a), b.actions ?? []));
  }

  @Get("handovers") handovers(@Headers("authorization") a?: string) { return wrap(() => this.svc.handovers(this.user(a))); }
  @Post("handovers") createHandover(@Headers("authorization") a: string, @Body() b: { driverId: string; currency: never }) {
    return wrap(() => this.svc.createHandover(this.user(a), b.driverId, b.currency ?? "ILS"));
  }
  @Post("handovers/:id/approve") approve(@Headers("authorization") a: string, @Param("id") id: string, @Body() b: { receivedMinor: number; approve?: boolean }) {
    return wrap(() => this.svc.approveHandover(this.user(a), id, b.receivedMinor ?? 0, b.approve !== false));
  }
  @Get("settlements") settlements(@Headers("authorization") a?: string) { return wrap(() => this.svc.settlements(this.user(a))); }
  @Post("settlements") createSettlement(@Headers("authorization") a: string, @Body() b: { merchantId: string; currency: never }) {
    return wrap(() => this.svc.createSettlement(this.user(a), b.merchantId, b.currency ?? "ILS"));
  }

  @Get("merchant/api-keys") apiKeys(@Headers("authorization") a?: string) { return wrap(() => this.svc.listApiKeys(this.user(a))); }
  @Post("merchant/api-keys") createApiKey(@Headers("authorization") a: string, @Body() b: { label?: string }) {
    return wrap(() => this.svc.createApiKey(this.user(a), b.label ?? ""));
  }
  @Get("merchant/webhooks") webhooks(@Headers("authorization") a?: string) { return wrap(() => this.svc.webhookInfo(this.user(a))); }
  @Post("merchant/webhooks") setWebhook(@Headers("authorization") a: string, @Body() b: { url: string }) {
    return wrap(() => this.svc.setWebhook(this.user(a), b.url ?? ""));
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
