import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMoreNotificationsScreen() {
  const lang = useUi((s) => s.lang);
  const labels = {
    notifications: t(lang, "notifications"),
  };
  return { labels };
}
