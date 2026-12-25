"use client";
import { useNotificationsSection } from "./useNotificationsSection";
import { styles } from "./NotificationsSection.styles";

export function NotificationsSection() {
  const { notifications, visibleNotifications, labels } = useNotificationsSection();
  return (
    <>
      <p className={styles.mutedSmall}>{labels.notificationsNote}</p>
      <div className={styles.cardSmallStack}>
        {visibleNotifications.map((n) => (
          <p key={n.id}><span className={styles.lavPillShapeBold}>{n.channel}</span> {n.message}</p>
        ))}
        {notifications.data?.length === 0 && <p className={styles.muted}>{labels.noData}</p>}
      </div>
    </>
  );
}
