import type { Shipment } from "@wasel/shared";

export interface RouteMapProps {
  stops: Shipment[];
  current: number;
}
