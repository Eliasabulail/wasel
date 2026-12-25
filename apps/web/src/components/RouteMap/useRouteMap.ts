import type { Shipment } from "@wasel/shared";
import { GRID_LINES_X, GRID_LINES_Y, GRID_LINES_Y2 } from "./RouteMap.constants";

export function useRouteMap(stops: Shipment[], current: number) {
  const pts = stops.slice(0, 6).map((_, i) => [40 + i * 52, 230 - i * 38] as const);
  const polylinePoints = pts.map((p) => p.join(",")).join(" ");
  const points = pts.map(([x, y], i) => ({
    x, y,
    r: i === current ? 11 : 6.5,
    fill: i === current ? "#ff6b4a" : i < current ? "#b8e62e" : "#fff",
    strokeWidth: i === current ? 0 : 2.5,
  }));
  const gridY = GRID_LINES_Y;
  const gridX = GRID_LINES_X;
  const gridY2 = GRID_LINES_Y2;
  return { points, polylinePoints, gridY, gridX, gridY2 };
}
