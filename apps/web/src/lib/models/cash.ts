import type { Currency } from "@wasel/shared";

/** View models for COD handovers and merchant settlements.
 *  Amounts stay integer minor units; format with models/format. */
export interface Handover {
  id: string; driverId: string; driverName: string; date: string;
  currency: Currency; expectedMinor: number; receivedMinor?: number;
  differenceMinor?: number; status: string; approverName?: string;
}

export interface Settlement {
  id: string; merchantName: string; currency: Currency; codMinor: number;
  feesMinor: number; netMinor: number; shipmentIds: string[];
  status: string; createdAt: string;
}
