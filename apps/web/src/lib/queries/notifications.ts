"use client";
import { useQuery } from "@tanstack/react-query";
import { listNotifications } from "@/lib/adapters/notifications.adapter";
import { useUi } from "@/stores/ui";

export function useNotifications(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["notifications", user?.id], enabled,
    queryFn: () => listNotifications(token),
  });
}
