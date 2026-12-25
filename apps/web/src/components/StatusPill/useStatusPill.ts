import { STATUS_LABEL } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { statusColors, statusDots } from "./StatusPill.styles";

export function useStatusPill(status: string) {
  const lang = useUi((s) => s.lang);
  const label = STATUS_LABEL[status]?.[lang] ?? status;
  const colorClass = statusColors[status] ?? "bg-lav";
  const dotClass = statusDots[status] ?? "bg-navy/40";
  return { label, colorClass, dotClass };
}
