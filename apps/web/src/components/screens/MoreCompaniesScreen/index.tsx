"use client";
import { BackToMore } from "@/components/BackToMore";
import { Shell } from "@/components/Shell";
import { BuildingIcon } from "@/components/icons";
import { CompaniesSection } from "@/components/sections/CompaniesSection";
import { useMoreCompaniesScreen } from "./useMoreCompaniesScreen";
import { styles } from "./MoreCompaniesScreen.styles";

export function MoreCompaniesScreen() {
  const { labels } = useMoreCompaniesScreen();
  return (
    <Shell>
      <BackToMore />
      <h1 className={styles.pageTitleRowCenterRow}><span aria-hidden className={styles.navyRoundedCentered}><BuildingIcon /></span>{labels.companies}</h1>
      <CompaniesSection />
    </Shell>
  );
}
