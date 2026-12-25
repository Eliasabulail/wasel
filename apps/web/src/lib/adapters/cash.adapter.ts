import { http, httpPost } from "../http.ts";
import { minorToMajor, parseMajorToMinor } from "../models/format.ts";
import type { Handover, Settlement } from "../models/cash.ts";

type HandoverDto = Partial<Handover> & { id: string };
export function mapHandover(dto: HandoverDto): Handover {
  return {
    id: dto.id, driverId: dto.driverId ?? "", driverName: dto.driverName ?? "",
    date: dto.date ?? "", currency: dto.currency ?? "ILS",
    expectedMinor: dto.expectedMinor ?? 0, receivedMinor: dto.receivedMinor,
    differenceMinor: dto.differenceMinor, status: dto.status ?? "",
    approverName: dto.approverName,
  };
}

type SettlementDto = Partial<Settlement> & { id: string };
export function mapSettlement(dto: SettlementDto): Settlement {
  return {
    id: dto.id, merchantName: dto.merchantName ?? "",
    currency: dto.currency ?? "ILS", codMinor: dto.codMinor ?? 0,
    feesMinor: dto.feesMinor ?? 0, netMinor: dto.netMinor ?? 0,
    shipmentIds: dto.shipmentIds ?? [], status: dto.status ?? "",
    createdAt: dto.createdAt ?? "",
  };
}

export const listHandovers = async (token: string | null) =>
  (await http<HandoverDto[]>("/v1/handovers", token)).map(mapHandover);

/** receivedText is the major-unit amount typed by the approver; when the
 *  field is untouched the expected amount is approved as received. */
export const approveHandover = (token: string | null, handover: Handover, receivedText?: string) =>
  httpPost(`/v1/handovers/${handover.id}/approve`, token, {
    receivedMinor: parseMajorToMinor(
      receivedText ?? minorToMajor(handover.expectedMinor, handover.currency),
      handover.currency),
  });

export const createHandover = (token: string | null, driverId: string) =>
  httpPost("/v1/handovers", token, { driverId, currency: "ILS" });

export const listSettlements = async (token: string | null) =>
  (await http<SettlementDto[]>("/v1/settlements", token)).map(mapSettlement);

export const createSettlement = async (token: string | null, merchantId: string) =>
  mapSettlement(await httpPost<SettlementDto>("/v1/settlements", token,
    { merchantId, currency: "ILS" }));
