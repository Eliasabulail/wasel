import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMoreMerchantsScreen() {
  const lang = useUi((s) => s.lang);
  const labels = {
    merchants: t(lang, "merchants"),
  };
  return { labels };
}
