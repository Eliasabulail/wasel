import { http } from "../http.ts";
import { normalizeCashHeld, normalizeSuccessRate } from "../models/format.ts";
import type { Reports } from "../models/reports.ts";

type ReportsDto = Partial<Omit<Reports, "successRate" | "drivers">> & {
  successRate?: number | null;
  drivers?: (Partial<Reports["drivers"][number]> & { id: string; name: string })[];
};

export function mapReports(dto: ReportsDto): Reports {
  return {
    successRate: normalizeSuccessRate(dto.successRate),
    delivered: dto.delivered ?? 0, failed: dto.failed ?? 0,
    failureReasons: dto.failureReasons ?? {},
    drivers: (dto.drivers ?? []).map((d) => ({
      id: d.id, name: d.name, activeStops: d.activeStops ?? 0,
      deliveredToday: d.deliveredToday ?? 0,
      cashHeld: normalizeCashHeld(d.cashHeld),
    })),
    codAgeing: dto.codAgeing ?? [],
  };
}

export const getReports = async (token: string | null) =>
  mapReports(await http<ReportsDto>("/v1/reports", token));
