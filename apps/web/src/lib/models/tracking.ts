import type { Currency } from "@wasel/shared";

/** Public tracking view for the recipient. */
export interface Track {
  trackingNumber: string; merchantName: string; companyName: string;
  status: string; city: string; codMinor: number; currency: Currency;
  driverName?: string; driverPhone?: string; deliveryCode?: string;
  events: { to: string; createdAt: string }[];
}
