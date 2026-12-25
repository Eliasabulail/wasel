"use client";
import { BackToMore } from "@/components/BackToMore";
import { Shell } from "@/components/Shell";
import { StoreIcon } from "@/components/icons";
import { MerchantsSection } from "@/components/sections/MerchantsSection";
import { useMoreMerchantsScreen } from "./useMoreMerchantsScreen";
import { styles } from "./MoreMerchantsScreen.styles";

export function MoreMerchantsScreen() {
  const { labels } = useMoreMerchantsScreen();
  return (
    <Shell>
      <BackToMore />
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><StoreIcon /></span>{labels.merchants}</h1>
      <MerchantsSection />
    </Shell>
  );
}
