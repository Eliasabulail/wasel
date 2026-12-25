"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createCompany, createMerchant, inviteStaff, listCompanies,
  listMerchantOptions,
} from "@/lib/adapters/companies.adapter";
import type {
  CreateCompanyInput, CreateMerchantInput, InviteStaffInput,
} from "@/lib/models/company";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useCompanies(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["tenants", user?.id], enabled,
    queryFn: () => listCompanies(token),
  });
}

export function useMerchantOptions(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["merchants", user?.id], enabled,
    queryFn: () => listMerchantOptions(token),
  });
}

export function useCreateCompanyMutation(
  options: MutationOptions<{ name: string }, CreateCompanyInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: CreateCompanyInput) => createCompany(token, input),
    ...options,
  });
}

export function useCreateMerchantMutation(
  options: MutationOptions<{ name: string }, CreateMerchantInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: CreateMerchantInput) => createMerchant(token, input),
    ...options,
  });
}

export function useInviteStaffMutation(
  options: MutationOptions<{ note: string }, InviteStaffInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: InviteStaffInput) => inviteStaff(token, input),
    ...options,
  });
}
