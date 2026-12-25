"use client";
import { useQuery } from "@tanstack/react-query";
import { getReports } from "@/lib/adapters/reports.adapter";
import { useUi } from "@/stores/ui";

export function useReports(enabled: boolean) {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["reports", user?.id], enabled,
    queryFn: () => getReports(token),
  });
}
