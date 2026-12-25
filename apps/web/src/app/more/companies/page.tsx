"use client";
import { Shell } from "@/components/Shell";
import { BuildingIcon } from "@/components/icons";
import { BackToMore, CompaniesSection } from "@/components/more-sections";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export default function CompaniesPage() {
  const lang = useUi((s) => s.lang);
  return (
    <Shell>
      <BackToMore />
      <h1 className="page-title flex items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-lime2"><BuildingIcon /></span>{t(lang, "companies")}</h1>
      <CompaniesSection />
    </Shell>
  );
}
