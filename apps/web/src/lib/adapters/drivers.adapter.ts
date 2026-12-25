import { http, httpPatch, httpPost } from "../http.ts";
import { normalizeCashHeld, normalizeSuccessRate } from "../models/format.ts";
import type {
  CreateDriverInput, DriverDetail, DriverRow, DriverStops, DriverSyncAction,
  DriverSyncResult, EditDriverInput,
} from "../models/driver.ts";
import { mapHandover } from "./cash.adapter.ts";

type DriverDto = Partial<DriverRow> & { id: string; name: string; successRate?: number | null };

export function mapDriverRow(dto: DriverDto): DriverRow {
  return {
    id: dto.id, name: dto.name, email: dto.email ?? "", phone: dto.phone ?? "",
    zone: dto.zone ?? "", vehicle: dto.vehicle ?? "", plate: dto.plate ?? "",
    active: dto.active !== false, tenantId: dto.tenantId ?? "",
    tenantName: dto.tenantName ?? "", branch: dto.branch ?? "",
    lastActivityAt: dto.lastActivityAt ?? null,
    activeStops: dto.activeStops ?? 0, assignedToday: dto.assignedToday ?? 0,
    deliveredToday: dto.deliveredToday ?? 0, failedToday: dto.failedToday ?? 0,
    stopsToday: dto.stopsToday ?? 0, totalDelivered: dto.totalDelivered ?? 0,
    totalFailed: dto.totalFailed ?? 0, attempts: dto.attempts ?? 0,
    successRate: normalizeSuccessRate(dto.successRate),
    cashHeld: normalizeCashHeld(dto.cashHeld),
  };
}

type DriverDetailDto = DriverDto & Partial<Omit<DriverDetail, keyof DriverRow>>;
export function mapDriverDetail(dto: DriverDetailDto): DriverDetail {
  return {
    ...mapDriverRow(dto),
    canManage: dto.canManage ?? false, stops: dto.stops ?? [],
    history: dto.history ?? [], failureReasons: dto.failureReasons ?? {},
    handovers: (dto.handovers ?? []).map(mapHandover),
    unassigned: dto.unassigned ?? [],
  };
}

export interface DriverFilters {
  search?: string; status?: string; zone?: string; tenantId?: string;
}

export async function listDrivers(token: string | null, filters: DriverFilters = {}) {
  const qs = new URLSearchParams({
    ...(filters.search && { search: filters.search }),
    ...(filters.status && { status: filters.status }),
    ...(filters.zone && { zone: filters.zone }),
    ...(filters.tenantId && { tenantId: filters.tenantId }),
  });
  const path = qs.toString() ? `/v1/drivers?${qs}` : "/v1/drivers";
  return (await http<DriverDto[]>(path, token)).map(mapDriverRow);
}

export const getDriver = async (token: string | null, id: string) =>
  mapDriverDetail(await http<DriverDetailDto>(`/v1/drivers/${id}`, token));

export const createDriver = async (token: string | null, input: CreateDriverInput) =>
  mapDriverRow(await httpPost<DriverDto>("/v1/drivers", token,
    { ...input, tenantId: input.tenantId || undefined }));

export const updateDriver = (token: string | null, id: string, edit: EditDriverInput) =>
  httpPatch(`/v1/drivers/${id}`, token, edit);

export const setDriverActive = (token: string | null, id: string, active: boolean) =>
  httpPost<{ unassignedCount: number; stillWithDriver: number }>(
    `/v1/drivers/${id}/${active ? "activate" : "deactivate"}`, token, {});

export const resetDriverPassword = (token: string | null, id: string, newPassword: string) =>
  httpPost(`/v1/drivers/${id}/reset-password`, token, { newPassword });

export const assignToDriver = (token: string | null, id: string, shipmentIds: string[]) =>
  httpPost<{ results: { ok: boolean; error?: string }[] }>(
    `/v1/drivers/${id}/assign`, token, { shipmentIds });

export const unassignFromDriver = (token: string | null, id: string, shipmentId: string) =>
  httpPost(`/v1/drivers/${id}/unassign`, token, { shipmentId });

type DriverStopsDto = Partial<DriverStops>;
export const getDriverStops = async (token: string | null): Promise<DriverStops> => {
  const dto = await http<DriverStopsDto>("/v1/driver/stops", token);
  return {
    driver: dto.driver ?? "", stops: dto.stops ?? [],
    cashHeld: normalizeCashHeld(dto.cashHeld),
  };
};

/** Offline queue sync: queued driver actions replayed in one request. */
export const syncDriverQueue = (token: string | null, actions: DriverSyncAction[]) =>
  httpPost<DriverSyncResult>("/v1/driver/sync", token, { actions });
