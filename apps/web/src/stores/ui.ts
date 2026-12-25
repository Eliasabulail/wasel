import { create } from "zustand";
import type { SessionUser } from "@wasel/shared";
import type { Lang } from "@/lib/i18n";

export interface QueuedAction {
  clientEventId: string; shipmentId: string; to: string; baseVersion?: number;
  failureReason?: string; proofType?: string; proofCode?: string; signatureData?: string;
  photoName?: string; collectedMinor?: number; label: string;
}
const QUEUE_KEY = "wasel-offline-queue";
export function loadQueue(): QueuedAction[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as QueuedAction[]; } catch { return []; }
}
export function saveQueue(q: QueuedAction[]) { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }

interface UiState {
  lang: Lang; token: string | null; user: SessionUser | null; simulateOffline: boolean;
  queue: QueuedAction[];
  setLang: (l: Lang) => void; setAuth: (token: string, user: SessionUser) => void; clearAuth: () => void;
  setOffline: (v: boolean) => void; setQueue: (q: QueuedAction[]) => void;
}
export const useUi = create<UiState>((set) => ({
  lang: "en",
  token: typeof window !== "undefined" ? localStorage.getItem("wasel-token") : null,
  user: typeof window !== "undefined" ? JSON.parse(localStorage.getItem("wasel-user") ?? "null") : null,
  simulateOffline: false,
  queue: typeof window !== "undefined" ? loadQueue() : [],
  setLang: (lang) => { localStorage.setItem("wasel-lang", lang); set({ lang }); },
  setAuth: (token, user) => {
    localStorage.setItem("wasel-token", token);
    localStorage.setItem("wasel-user", JSON.stringify(user));
    set({ token, user });
  },
  clearAuth: () => {
    localStorage.removeItem("wasel-token");
    localStorage.removeItem("wasel-user");
    set({ token: null, user: null });
  },
  setOffline: (simulateOffline) => set({ simulateOffline }),
  setQueue: (queue) => { saveQueue(queue); set({ queue }); },
}));
export const isOffline = (simulate: boolean) =>
  simulate || (typeof navigator !== "undefined" && !navigator.onLine);
