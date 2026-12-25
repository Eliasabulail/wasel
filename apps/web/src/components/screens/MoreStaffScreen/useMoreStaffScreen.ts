import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMoreStaffScreen() {
  const lang = useUi((s) => s.lang);
  const labels = {
    staff: t(lang, "staff"),
  };
  return { labels };
}
