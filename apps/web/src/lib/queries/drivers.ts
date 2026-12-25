"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  assignToDriver, createDriver, getDriver, getDriverStops, listDrivers,
  resetDriverPassword, setDriverActive, syncDriverQueue, unassignFromDriver,
  updateDriver, type DriverFilters,
} from "@/lib/adapters/drivers.adapter";
import type {
  CreateDriverInput, DriverRow, DriverSyncAction, DriverSyncResult,
  EditDriverInput,
} from "@/lib/models/driver";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useDrivers(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["drivers", user?.id], enabled,
    queryFn: () => listDrivers(token),
  });
}

export function useDriversAdmin(filters: DriverFilters, enabled: boolean) {
  const { token, user } = useUi();
  const qs = new URLSearchParams({
    ...(filters.search && { search: filters.search }),
    ...(filters.status && { status: filters.status }),
    ...(filters.zone && { zone: filters.zone }),
    ...(filters.tenantId && { tenantId: filters.tenantId }),
  });
  return useQuery({
    queryKey: ["drivers-admin", user?.id, qs.toString()], enabled,
    queryFn: () => listDrivers(token, filters),
  });
}

export function useDriverCount(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["drivers-count", user?.id], enabled,
    queryFn: () => listDrivers(token),
  });
}

export function useDriverDetail(id: string, enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["driver-detail", user?.id, id], enabled,
    queryFn: () => getDriver(token, id),
  });
}

export function useDriverStops(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["driver-stops", user?.id], enabled,
    queryFn: () => getDriverStops(token),
  });
}

export function useCreateDriverMutation(
  options: MutationOptions<DriverRow, CreateDriverInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: CreateDriverInput) => createDriver(token, input),
    ...options,
  });
}

export function useUpdateDriverMutation(
  id: string, options: MutationOptions<unknown, EditDriverInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (edit: EditDriverInput) => updateDriver(token, id, edit),
    ...options,
  });
}

export function useSetDriverActiveMutation(
  id: string,
  options: MutationOptions<{ unassignedCount: number; stillWithDriver: number }, boolean> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (active: boolean) => setDriverActive(token, id, active),
    ...options,
  });
}

export function useResetDriverPasswordMutation(
  id: string, options: MutationOptions<unknown, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (newPassword: string) => resetDriverPassword(token, id, newPassword),
    ...options,
  });
}

export function useAssignToDriverMutation(
  id: string,
  options: MutationOptions<{ results: { ok: boolean; error?: string }[] }, string[]> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (shipmentIds: string[]) => assignToDriver(token, id, shipmentIds),
    ...options,
  });
}

export function useUnassignFromDriverMutation(
  id: string, options: MutationOptions<unknown, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (shipmentId: string) => unassignFromDriver(token, id, shipmentId),
    ...options,
  });
}

export function useSyncDriverQueueMutation(
  options: MutationOptions<DriverSyncResult, DriverSyncAction[]> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (actions: DriverSyncAction[]) => syncDriverQueue(token, actions),
    ...options,
  });
}
