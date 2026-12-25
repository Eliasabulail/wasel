"use client";
import { BackToMore } from "@/components/BackToMore";
import { Shell } from "@/components/Shell";
import { UsersIcon } from "@/components/icons";
import { StaffSection } from "@/components/sections/StaffSection";
import { useMoreStaffScreen } from "./useMoreStaffScreen";
import { styles } from "./MoreStaffScreen.styles";

export function MoreStaffScreen() {
  const { labels } = useMoreStaffScreen();
  return (
    <Shell>
      <BackToMore />
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><UsersIcon /></span>{labels.staff}</h1>
      <StaffSection />
    </Shell>
  );
}
