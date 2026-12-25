import { useNotifications } from "@/lib/queries/notifications";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useNotificationsSection() {
  const { lang, user } = useUi();
  const notifications = useNotifications(!!user);
  const visibleNotifications = (notifications.data ?? []).slice(0, 20);
  const labels = {
    notificationsNote: t(lang, "notificationsNote"),
    noData: t(lang, "noData"),
  };
  return { notifications, visibleNotifications, labels };
}
