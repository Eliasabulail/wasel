import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useBackToMore() {
  const lang = useUi((s) => s.lang);
  const labels = {
    backToMore: t(lang, "backToMore"),
  };
  return { labels };
}
