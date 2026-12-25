import type { Shipment } from "@wasel/shared";
import type { CashHeld } from "./format.ts";
import type { Handover } from "./cash.ts";

/** View model for a driver row (list, board, cash and reports screens). */
export interface DriverRow {
  id: string; name: string; email: string; phone: string; zone: string;
  vehicle: string; plate: string; active: boolean; tenantId: string;
  tenantName: string; branch: string; lastActivityAt: string | null;
  activeStops: number; assignedToday: number; deliveredToday: number;
  failedToday: number; stopsToday: number; totalDelivered: number;
  totalFailed: number; attempts: number; successRate: number;
  cashHeld: CashHeld;
}

export interface DriverDetail extends DriverRow {
  canManage: boolean; stops: Shipment[]; history: Shipment[];
  failureReasons: Record<string, number>; handovers: Handover[];
  unassigned: Shipment[];
}

/** The driver's own stops for today, plus cash currently held. */
export interface DriverStops {
  driver: string; stops: Shipment[]; cashHeld: CashHeld;
}

/** One queued offline driver action, synced when back online. */
export interface DriverSyncAction {
  clientEventId: string; shipmentId: string; to: string; baseVersion?: number;
  failureReason?: string; proofType?: string; proofCode?: string;
  signatureData?: string; photoName?: string; collectedMinor?: number;
  label: string;
}

export interface DriverSyncResult {
  results: { status: string; error?: string; detail?: string }[];
}

export interface CreateDriverInput {
  name: string; email: string; phone: string; password: string;
  zone: string; vehicle: string; plate: string; tenantId: string;
}

export interface EditDriverInput {
  name: string; email: string; phone: string; zone: string;
  vehicle: string; plate: string;
}
