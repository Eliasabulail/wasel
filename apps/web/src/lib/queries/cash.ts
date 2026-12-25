"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  approveHandover, createHandover, createSettlement, listHandovers,
  listSettlements,
} from "@/lib/adapters/cash.adapter";
import type { Handover, Settlement } from "@/lib/models/cash";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useHandovers(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["handovers", user?.id], enabled,
    queryFn: () => listHandovers(token),
  });
}

export function useSettlements(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["settlements", user?.id], enabled,
    queryFn: () => listSettlements(token),
  });
}

export interface ApproveHandoverVars {
  handover: Handover; receivedText?: string;
}

export function useApproveHandoverMutation(
  options: MutationOptions<unknown, ApproveHandoverVars> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (vars: ApproveHandoverVars) =>
      approveHandover(token, vars.handover, vars.receivedText),
    ...options,
  });
}

export function useCreateHandoverMutation(
  options: MutationOptions<unknown, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (driverId: string) => createHandover(token, driverId),
    ...options,
  });
}

export function useCreateSettlementMutation(
  options: MutationOptions<Settlement, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (merchantId: string) => createSettlement(token, merchantId),
    ...options,
  });
}
