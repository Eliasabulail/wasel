import { http, httpPost } from "../http.ts";
import type { Track } from "../models/tracking.ts";

type TrackDto = Partial<Track> & { trackingNumber: string };
export function mapTrack(dto: TrackDto): Track {
  return {
    trackingNumber: dto.trackingNumber, merchantName: dto.merchantName ?? "",
    companyName: dto.companyName ?? "", status: dto.status ?? "",
    city: dto.city ?? "", codMinor: dto.codMinor ?? 0,
    currency: dto.currency ?? "ILS", driverName: dto.driverName,
    driverPhone: dto.driverPhone, deliveryCode: dto.deliveryCode,
    events: dto.events ?? [],
  };
}

export const getTrack = async (trackingToken: string) =>
  mapTrack(await http<TrackDto>(`/v1/public/track/${trackingToken}`));

export const requestDeliveryTimeChange = (trackingToken: string) =>
  httpPost(`/v1/public/track/${trackingToken}/change-time`, null,
    { note: "Recipient asked to change delivery time" });
