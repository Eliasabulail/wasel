"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getTrack, requestDeliveryTimeChange } from "@/lib/adapters/tracking.adapter";
import type { MutationOptions } from "./options";

export function useTrack(trackingToken: string) {
  return useQuery({
    queryKey: ["track", trackingToken],
    queryFn: () => getTrack(trackingToken),
    refetchInterval: 15000,
  });
}

export function useChangeDeliveryTimeMutation(
  trackingToken: string, options: MutationOptions<unknown, void> = {},
) {
  return useMutation({
    mutationFn: () => requestDeliveryTimeChange(trackingToken),
    ...options,
  });
}
