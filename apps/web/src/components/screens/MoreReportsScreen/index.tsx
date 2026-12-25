"use client";
import { BackToMore } from "@/components/BackToMore";
import { Shell } from "@/components/Shell";
import { ChartIcon } from "@/components/icons";
import { ReportsSection } from "@/components/sections/ReportsSection";
import { useMoreReportsScreen } from "./useMoreReportsScreen";
import { styles } from "./MoreReportsScreen.styles";

export function MoreReportsScreen() {
  const { labels } = useMoreReportsScreen();
  return (
    <Shell>
      <BackToMore />
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><ChartIcon /></span>{labels.reports}</h1>
      <ReportsSection />
    </Shell>
  );
}
