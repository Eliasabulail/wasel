import type { Currency } from "@wasel/shared";
import type { CashHeld } from "./format.ts";

export interface Reports {
  successRate: number; delivered: number; failed: number;
  failureReasons: Record<string, number>;
  drivers: {
    id: string; name: string; activeStops: number; deliveredToday: number;
    cashHeld: CashHeld;
  }[];
  codAgeing: {
    trackingNumber: string; merchantName: string; codMinor: number;
    currency: Currency; days: number;
  }[];
}
