"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { useProviders } from "./useProviders";
import type { ProvidersProps } from "./Providers.types";

export function Providers({ children }: ProvidersProps) {
  const { client } = useProviders();
  return (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
