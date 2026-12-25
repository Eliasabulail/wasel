"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  assignShipments, createShipment, getBoard, getShipment, importShipments,
  listMerchantShipments, listShipments, transitionShipment, updateShipment,
} from "@/lib/adapters/shipments.adapter";
import type {
  CreateShipmentInput, Shipment, ShipmentFilters, TransitionInput,
} from "@/lib/models/shipment";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useBoard(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({ queryKey: ["board", user?.id], enabled, queryFn: () => getBoard(token) });
}

export function useShipments(filters: ShipmentFilters, enabled: boolean) {
  const { token, user } = useUi();
  const qs = new URLSearchParams({
    limit: "60",
    ...(filters.status && { status: filters.status }),
    ...(filters.zone && { zone: filters.zone }),
    ...(filters.driverId && { driverId: filters.driverId }),
    ...(filters.search && { search: filters.search }),
  });
  return useQuery({
    queryKey: ["shipments", user?.id, qs.toString()], enabled,
    queryFn: () => listShipments(token, filters),
  });
}

export function useMerchantShipments(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["merchant-shipments", user?.id], enabled,
    queryFn: () => listMerchantShipments(token),
  });
}

export function useShipment(id: string, enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["shipment", id, user?.id], enabled,
    queryFn: () => getShipment(token, id),
  });
}

export function useAssignShipmentsMutation(
  options: MutationOptions<unknown, { shipmentIds: string[]; driverId: string }> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (vars: { shipmentIds: string[]; driverId: string }) =>
      assignShipments(token, vars.shipmentIds, vars.driverId),
    ...options,
  });
}

export function useImportShipmentsMutation(
  options: MutationOptions<{ created: string[]; errors: string[] }, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (csv: string) => importShipments(token, csv),
    ...options,
  });
}

export function useCreateShipmentMutation(
  options: MutationOptions<Shipment, CreateShipmentInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: CreateShipmentInput) => createShipment(token, input),
    ...options,
  });
}

export function useTransitionShipmentMutation(
  id: string, options: MutationOptions<unknown, TransitionInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: TransitionInput) => transitionShipment(token, id, input),
    ...options,
  });
}

export function useUpdateShipmentMutation(
  id: string, options: MutationOptions<unknown, Record<string, string>> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (edit: Record<string, string>) => updateShipment(token, id, edit),
    ...options,
  });
}
