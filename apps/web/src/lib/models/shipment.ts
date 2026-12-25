import { TRANSITIONS, type Currency, type Shipment, type ShipmentEvent, type ShipmentStatus } from "@wasel/shared";

export type { Shipment };

export interface ShipmentList {
  items: Shipment[]; total: number;
}

export interface ShipmentDetail extends Shipment {
  proofCode?: string; events: ShipmentEvent[];
}

export interface Board {
  branch: string; total: number; delivered: number; onRoad: number;
  waiting: number; failed: number;
  needsYou: {
    kind: string; count: number; title: string; detail: string;
    action: string; shipmentId?: string; handoverId?: string;
  }[];
  conflicts: { id: string; detail: string }[];
}

export interface ShipmentFilters {
  status?: string; zone?: string; driverId?: string; search?: string;
}

/** New-shipment form values; COD is a major-unit string from the input. */
export interface CreateShipmentInput {
  recipientName: string; recipientPhone: string; city: string; area: string;
  landmark: string; notes: string; weightKg: string; cod: string;
  currency: Currency; serviceType: string; merchantId: string;
  externalOrderId: string;
}

export interface TransitionInput {
  to: string; failureReason?: string; proofType?: string;
  proofCode?: string; collectedMinor?: number;
  clientEventId?: string; baseVersion?: number; signatureData?: string;
  photoName?: string; label?: string;
}

export const allowedTransitions = (status: ShipmentStatus): ShipmentStatus[] =>
  TRANSITIONS[status];
