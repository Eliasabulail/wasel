"use client";
import { Shell } from "@/components/Shell";
import { UsersIcon } from "@/components/icons";
import { BackToMore, StaffSection } from "@/components/more-sections";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export default function StaffPage() {
  const lang = useUi((s) => s.lang);
  return (
    <Shell>
      <BackToMore />
      <h1 className="page-title flex items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-lime2"><UsersIcon /></span>{t(lang, "staff")}</h1>
      <StaffSection />
    </Shell>
  );
}
