"use client";
import { BackToMore } from "@/components/BackToMore";
import { Shell } from "@/components/Shell";
import { BellIcon } from "@/components/icons";
import { NotificationsSection } from "@/components/sections/NotificationsSection";
import { useMoreNotificationsScreen } from "./useMoreNotificationsScreen";
import { styles } from "./MoreNotificationsScreen.styles";

export function MoreNotificationsScreen() {
  const { labels } = useMoreNotificationsScreen();
  return (
    <Shell>
      <BackToMore />
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><BellIcon /></span>{labels.notifications}</h1>
      <NotificationsSection />
    </Shell>
  );
}
