"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DemoUser } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { BoardIcon, CashIcon, MoreIcon, TruckIcon } from "@/components/icons";

export function useAuth() {
  const { token, user } = useUi();
  return { token, user };
}

export function RoleSwitcher() {
  const { lang, user, setAuth } = useUi();
  const qc = useQueryClient();
  const router = useRouter();
  const { data: users } = useQuery({
    queryKey: ["demo-users"],
    queryFn: () => api<DemoUser[]>("/v1/auth/demo-users"),
  });
  async function switchTo(email: string) {
    const res = await post<{ token: string; user: DemoUser }>("/v1/auth/login", null, { email, password: "demo1234" });
    setAuth(res.token, res.user);
    qc.invalidateQueries();
    router.push(res.user.role === "driver" ? "/driver" : res.user.role === "merchant" ? "/merchant" : "/");
  }
  return (
    <label className="block">
      <span className="label">{t(lang, "switchRole")} · {t(lang, "passwordNote")}</span>
      <select className="input" value={user?.email ?? ""} onChange={(e) => switchTo(e.target.value)}>
        <option value="" disabled>{t(lang, "login")}</option>
        {(users ?? []).map((u) => (
          <option key={u.id} value={u.email}>{u.name} — {u.role.replaceAll("_", " ")} ({u.tenantName})</option>
        ))}
      </select>
    </label>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { lang, setLang, user } = useUi();
  const pathname = usePathname();
  const tabs = [
    { href: "/", label: t(lang, "board"), Icon: BoardIcon },
    { href: "/driver", label: t(lang, "driverView"), Icon: TruckIcon },
    { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
    { href: "/reports", label: t(lang, "more"), Icon: MoreIcon },
  ];
  return (
    <div className="mx-auto max-w-5xl px-3 pb-28 pt-3 sm:px-5">
      <header className="no-print mb-3 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-lg font-black text-lime2">و</span>
          <span className="leading-tight">
            <span className="block text-lg font-black tracking-tight">Wasel <span className="text-coral">واصل</span></span>
            <span className="block text-xs text-navy/50">{user ? `${user.name} · ${user.role.replaceAll("_", " ")}` : "Delivery tracking"}</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/merchant" className="pill hidden !bg-white shadow-card sm:inline-flex">{t(lang, "merchant")}</Link>
          <button className="pill !bg-white shadow-card" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
            {lang === "en" ? "العربية" : "English"}
          </button>
        </div>
      </header>
      {!user && (
        <div className="card mb-3 border-2 border-lime2">
          <RoleSwitcher />
          <p className="mt-2 text-sm text-navy/60">
            {t(lang, "demoTracking")}: <Link className="font-bold underline" href="/track/demo-omar-tracking-token">/track/demo-omar-tracking-token</Link>
          </p>
        </div>
      )}
      {children}
      <nav aria-label="Main" className="no-print fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-stretch justify-between gap-1 rounded-full bg-navy p-1.5 shadow-nav">
        {tabs.map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-1.5 text-xs font-bold transition active:scale-[.97] ${active ? "bg-lime2 text-navy" : "text-white/85"}`}>
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const lang = useUi((s) => s.lang);
  const colors: Record<string, string> = {
    delivered: "bg-lime2/40", out_for_delivery: "bg-coral-light text-[#9a2f14]", failed_attempt: "bg-red-100 text-red-800",
    created: "bg-amber-100 text-amber-900", cancelled: "bg-navy/10 text-navy/60", returned: "bg-navy/10 text-navy/60",
    assigned: "bg-violet2/15 text-violet-900", picked_up: "bg-violet2/15 text-violet-900", at_hub: "bg-violet2/15 text-violet-900",
    return_in_transit: "bg-navy/10 text-navy/60",
  };
  const dots: Record<string, string> = {
    delivered: "bg-lime2-dark", out_for_delivery: "bg-coral", failed_attempt: "bg-red-500",
    created: "bg-amber-500", assigned: "bg-violet2", picked_up: "bg-violet2", at_hub: "bg-violet2",
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${colors[status] ?? "bg-lav"}`}>
    <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${dots[status] ?? "bg-navy/40"}`} />
    {STATUS_LABEL[status]?.[lang] ?? status}
  </span>;
}
