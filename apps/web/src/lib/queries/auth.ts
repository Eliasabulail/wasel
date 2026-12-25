"use client";
import { useMutation } from "@tanstack/react-query";
import { changePassword, login } from "@/lib/adapters/auth.adapter";
import type { ChangePasswordInput, LoginResult } from "@/lib/models/auth";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useLoginMutation(
  options: MutationOptions<LoginResult, { email: string; password: string }> = {},
) {
  return useMutation({
    mutationFn: (vars: { email: string; password: string }) => login(vars.email, vars.password),
    ...options,
  });
}

export function useChangePasswordMutation(
  options: MutationOptions<unknown, ChangePasswordInput> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (input: ChangePasswordInput) => changePassword(token, input),
    ...options,
  });
}
