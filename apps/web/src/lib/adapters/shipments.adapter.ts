import { http, httpPatch, httpPost } from "../http.ts";
import { parseMajorToMinor } from "../models/format.ts";
import type {
  Board, CreateShipmentInput, Shipment, ShipmentDetail, ShipmentFilters,
  ShipmentList, TransitionInput,
} from "../models/shipment.ts";

type BoardDto = Partial<Board>;
export function mapBoard(dto: BoardDto): Board {
  return {
    branch: dto.branch ?? "", total: dto.total ?? 0,
    delivered: dto.delivered ?? 0, onRoad: dto.onRoad ?? 0,
    waiting: dto.waiting ?? 0, failed: dto.failed ?? 0,
    needsYou: dto.needsYou ?? [], conflicts: dto.conflicts ?? [],
  };
}

export const getBoard = async (token: string | null) =>
  mapBoard(await http<BoardDto>("/v1/board", token));

export function listShipments(token: string | null, filters: ShipmentFilters = {}) {
  const qs = new URLSearchParams({
    limit: "60",
    ...(filters.status && { status: filters.status }),
    ...(filters.zone && { zone: filters.zone }),
    ...(filters.driverId && { driverId: filters.driverId }),
    ...(filters.search && { search: filters.search }),
  });
  return http<ShipmentList>(`/v1/shipments?${qs}`, token);
}

export const listMerchantShipments = (token: string | null) =>
  http<{ items: Shipment[] }>("/v1/shipments?limit=30", token);

export const getShipment = (token: string | null, id: string) =>
  http<ShipmentDetail>(`/v1/shipments/${id}`, token);

export const createShipment = (token: string | null, input: CreateShipmentInput) =>
  httpPost<Shipment>("/v1/shipments", token, {
    ...input, zone: input.city, weightKg: Number(input.weightKg),
    codMinor: parseMajorToMinor(input.cod, input.currency),
    idempotencyKey: crypto.randomUUID(),
  });

export const transitionShipment = (token: string | null, id: string, input: TransitionInput) =>
  httpPost(`/v1/shipments/${id}/transitions`, token, input);

export const updateShipment = (token: string | null, id: string, edit: Record<string, string>) =>
  httpPatch(`/v1/shipments/${id}`, token, edit);

export const assignShipments = (token: string | null, shipmentIds: string[], driverId: string) =>
  httpPost("/v1/assignments", token, { shipmentIds, driverId });

export const importShipments = (token: string | null, csv: string) =>
  httpPost<{ created: string[]; errors: string[] }>("/v1/shipments/import", token, { csv });
