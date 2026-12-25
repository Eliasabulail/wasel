"use client";
/** Profile Hub — the More tab (Direction 1, approved 2026-12-25).
 *  Identity card + grouped, role-filtered menu; every row is a real screen. */
import Link from "next/link";
import type { ReactElement } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Shell } from "@/components/Shell";
import {
  BellIcon, BuildingIcon, CashIcon, ChartIcon, ChevronIcon, GearIcon,
  GlobeIcon, StoreIcon, TruckIcon, UsersIcon,
} from "@/components/icons";
import { canManage, realCompanies, useTenants } from "@/components/more-sections";
import { api } from "@/lib/api";
import { initials } from "@/lib/drivers";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { moreSections, type MoreIcon } from "@/lib/more-menu";
import { useUi } from "@/stores/ui";

const ICONS: Record<MoreIcon, (p: { className?: string }) => ReactElement> = {
  companies: BuildingIcon, merchants: StoreIcon, staff: UsersIcon,
  drivers: TruckIcon, reports: ChartIcon, notifications: BellIcon,
  cash: CashIcon, merchant: StoreIcon, settings: GearIcon, language: GlobeIcon,
};
const TILES: Record<MoreIcon, string> = {
  companies: "bg-lav text-navy", merchants: "bg-coral-light text-[#9a2f14]",
  staff: "bg-lime2/35 text-navy", drivers: "bg-lav text-navy",
  reports: "bg-lav text-navy", notifications: "bg-amber-100 text-amber-900",
  cash: "bg-lime2/35 text-navy", merchant: "bg-coral-light text-[#9a2f14]",
  settings: "bg-lav text-navy", language: "bg-lime2/35 text-navy",
};

export default function MorePage() {
  const { lang, setLang, token, user, clearAuth } = useUi();
  const router = useRouter();
  const qc = useQueryClient();
  const tenants = useTenants();
  const companies = realCompanies(tenants.data);
  const canDrivers = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const drivers = useQuery({
    queryKey: ["drivers-count", user?.id], enabled: canDrivers,
    queryFn: () => api<unknown[]>("/v1/drivers", token),
  });
  const notifications = useQuery({
    queryKey: ["notifications", user?.id], enabled: !!user,
    queryFn: () => api<unknown[]>("/v1/notifications", token),
  });
  if (!user) return <Shell><div className="card"><p className="font-bold">{t(lang, "login")}</p></div></Shell>;
  const counts: Record<string, number | undefined> = {
    companies: canManage(user.role) ? companies.length : undefined,
    merchants: canManage(user.role) ? companies.reduce((a, c) => a + c.merchants.length, 0) : undefined,
    staff: canManage(user.role) ? companies.reduce((a, c) => a + c.staff.length, 0) : undefined,
    drivers: canDrivers ? drivers.data?.length : undefined,
    notifications: notifications.data?.length,
  };
  const rowClass = "flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-start transition active:bg-lav";
  return (
    <Shell>
      <h1 className="page-title">{t(lang, "more")}</h1>
      <Link href="/settings" className="flex items-center gap-3 rounded-[1.6rem] bg-navy p-4 text-white shadow-card transition active:scale-[.99]">
        <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-lime2 text-xl font-black text-navy">
          {initials(user.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-black">{user.name}</span>
          <span className="block truncate text-sm text-white/70">
            {ROLE_LABEL[user.role]?.[lang] ?? user.role} · {user.tenantName}
          </span>
        </span>
        <ChevronIcon className="h-5 w-5 text-white/60" />
      </Link>

      {moreSections(user.role).map((section) => (
        <section key={section.id}>
          <h2 className="section-title !mt-5 text-xs uppercase tracking-widest text-navy/45">{t(lang, section.title)}</h2>
          <div className="card !p-0 overflow-hidden">
            {section.items.map((item, i) => {
              const Icon = ICONS[item.icon];
              const count = item.count ? counts[item.count] : undefined;
              const inner = (
                <>
                  <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${TILES[item.icon]}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-black">{t(lang, item.label)}</span>
                    <span className="block truncate text-sm text-navy/55">{t(lang, item.sub)}</span>
                  </span>
                  {count !== undefined && (
                    <span className="rounded-full bg-lav px-2.5 py-1 text-xs font-black">{count}</span>
                  )}
                  <ChevronIcon className="h-5 w-5 text-navy/35" />
                </>
              );
              const cls = `${rowClass}${i > 0 ? " border-t border-navy/5" : ""}`;
              return item.href === "#language" ? (
                <button key={item.id} type="button" className={cls}
                  onClick={() => setLang(lang === "en" ? "ar" : "en")}>{inner}</button>
              ) : (
                <Link key={item.id} href={item.href} className={cls}>{inner}</Link>
              );
            })}
          </div>
        </section>
      ))}

      <button type="button"
        className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full bg-coral-light font-black text-[#9a2f14] transition active:scale-[.98]"
        onClick={() => { clearAuth(); qc.clear(); router.push("/login"); }}>
        {t(lang, "signOut")}
      </button>
    </Shell>
  );
}
