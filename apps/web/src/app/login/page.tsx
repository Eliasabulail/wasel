"use client";
import { Shell, RoleSwitcher } from "@/components/Shell";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export default function LoginPage() {
  const lang = useUi((s) => s.lang);
  return (
    <Shell>
      <div className="mx-auto max-w-md">
        <div className="rounded-[2rem] bg-navy p-6 text-white">
          <p className="text-3xl font-black">Wasel <span className="text-lime2">واصل</span></p>
          <p className="mt-1 text-white/70">{t(lang, "login")}</p>
        </div>
        <div className="card mt-3"><RoleSwitcher /></div>
      </div>
    </Shell>
  );
}
