"use client";
import { useRouteMap } from "./useRouteMap";
import { styles } from "./RouteMap.styles";
import type { RouteMapProps } from "./RouteMap.types";

export function RouteMap({ stops, current }: RouteMapProps) {
  const { points, polylinePoints, gridY, gridX, gridY2 } = useRouteMap(stops, current);
  return (
    <svg viewBox="0 0 360 280" className={styles.fullWidth} style={{ direction: "ltr" }} aria-hidden>
      <rect width="360" height="280" fill="#e9e7f5" />
      {gridY.map((y) => <line key={y} x1="0" y1={y} x2="360" y2={y - 34} stroke="#ffffff" strokeWidth="14" />)}
      {gridX.map((x) => <line key={x} x1={x} y1="0" x2={x - 26} y2="280" stroke="#ffffff" strokeWidth="14" />)}
      {gridY2.map((y) => <line key={y} x1="0" y1={y} x2="360" y2={y - 20} stroke="#dcd8ef" strokeWidth="5" />)}
      <polyline points={polylinePoints} fill="none" stroke="#141433" strokeWidth="3.5" strokeDasharray="0.1 10" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.fill} stroke="#141433" strokeWidth={p.strokeWidth} />
      ))}
    </svg>
  );
}
