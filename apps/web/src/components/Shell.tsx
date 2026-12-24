"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DemoUser } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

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
    { href: "/", label: t(lang, "board") },
    { href: "/driver", label: t(lang, "driverView") },
    { href: "/cash", label: t(lang, "cash") },
    { href: "/reports", label: t(lang, "more") },
  ];
  return (
    <div className="mx-auto max-w-5xl px-3 pb-28 pt-3 sm:px-5">
      <header className="no-print mb-3 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-navy text-lg font-black text-lime2">و</span>
          <span className="leading-tight">
            <span className="block text-lg font-black">Wasel <span className="text-coral">واصل</span></span>
            <span className="block text-xs text-navy/50">{user ? `${user.name} · ${user.role.replaceAll("_", " ")}` : "Delivery tracking"}</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/merchant" className="pill hidden sm:block">{t(lang, "merchant")}</Link>
          <button className="pill" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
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
      <nav className="no-print fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-center justify-between rounded-full bg-navy p-1.5 shadow-nav">
        {tabs.map((tab) => (
          <Link key={tab.href} href={tab.href}
            className={`flex-1 rounded-full px-2 py-2.5 text-center text-sm font-bold ${pathname === tab.href ? "bg-lime2 text-navy" : "text-white"}`}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const lang = useUi((s) => s.lang);
  const colors: Record<string, string> = {
    delivered: "bg-lime2/40", out_for_delivery: "bg-coral-light", failed_attempt: "bg-red-100",
    created: "bg-amber-100", cancelled: "bg-navy/10", returned: "bg-navy/10",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${colors[status] ?? "bg-lav"}`}>
    {STATUS_LABEL[status]?.[lang] ?? status}
  </span>;
}
