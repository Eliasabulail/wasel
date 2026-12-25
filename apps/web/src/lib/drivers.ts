import { formatMoney, type Currency } from "@wasel/shared";

export interface DriverRow {
  id: string; name: string; email: string; phone: string; zone: string;
  vehicle: string; plate: string; active: boolean; tenantId: string;
  tenantName: string; branch: string; lastActivityAt: string | null;
  activeStops: number; assignedToday: number; deliveredToday: number;
  failedToday: number; stopsToday: number; totalDelivered: number;
  totalFailed: number; attempts: number; successRate: number;
  cashHeld: Record<string, number>;
}
export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const cashText = (cash: Record<string, number>, lang: "en" | "ar") =>
  Object.entries(cash).map(([c, v]) => formatMoney(v, c as Currency, lang)).join(" · ")
  || formatMoney(0, "ILS", lang);
