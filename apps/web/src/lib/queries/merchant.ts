"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  createApiKey, getWebhooks, listApiKeys, saveWebhook,
} from "@/lib/adapters/merchant.adapter";
import { useUi } from "@/stores/ui";
import type { MutationOptions } from "./options";

export function useApiKeys(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["api-keys", user?.id], enabled,
    queryFn: () => listApiKeys(token),
  });
}

export function useWebhooks(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["webhooks", user?.id], enabled,
    queryFn: () => getWebhooks(token),
  });
}

export function useCreateApiKeyMutation(
  options: MutationOptions<{ apiKey: string; note: string }, void> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: () => createApiKey(token),
    ...options,
  });
}

export function useSaveWebhookMutation(
  options: MutationOptions<{ url: string; secret: string }, string> = {},
) {
  const token = useUi((s) => s.token);
  return useMutation({
    mutationFn: (url: string) => saveWebhook(token, url),
    ...options,
  });
}
