"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useUi } from "@/stores/ui";
import type { Lang } from "@/lib/i18n";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000 } } }));
  const lang = useUi((s) => s.lang);
  useEffect(() => {
    const saved = localStorage.getItem("wasel-lang") as Lang | null;
    if (saved && saved !== lang) useUi.getState().setLang(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang === "ar" ? "ar" : "en";
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
