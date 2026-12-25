import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMoreReportsScreen() {
  const lang = useUi((s) => s.lang);
  const labels = {
    reports: t(lang, "reports"),
  };
  return { labels };
}
