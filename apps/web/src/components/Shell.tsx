"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionUser } from "@wasel/shared";
import { post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { BoardIcon, CashIcon, LockIcon, MoreIcon, StoreIcon, TruckIcon, UserIcon } from "@/components/icons";
import { RibbonWIcon } from "@/components/Logo";

export function useAuth() {
  const { token, user } = useUi();
  return { token, user };
}

/** Real email + password login. No demo accounts, no prefill. */
export function LoginForm() {
  const { lang, setAuth } = useUi();
  const qc = useQueryClient();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => post<{ token: string; user: SessionUser }>(
      "/v1/auth/login", null, { email: email.trim(), password }),
    onSuccess: (res) => {
      setAuth(res.token, res.user);
      qc.invalidateQueries();
      router.push(res.user.role === "driver" ? "/driver"
        : res.user.role === "merchant" ? "/merchant" : "/");
    },
  });
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); login.mutate(); }}>
      <label>
        <span className="label">{t(lang, "email")}</span>
        <input className="input" dir="ltr" type="email" autoComplete="username" required
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.ps" />
      </label>
      <label>
        <span className="label">{t(lang, "password")}</span>
        <input className="input" dir="ltr" type="password" autoComplete="current-password" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {login.error && (
        <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700" role="alert">
          {(login.error as Error).message}
        </p>
      )}
      <button className="btn-lime w-full text-base" disabled={login.isPending}>
        <LockIcon className="h-5 w-5" />{t(lang, "login")}
      </button>
    </form>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { lang, setLang, user, clearAuth } = useUi();
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  // Bottom nav per role. The Driver tab is the driver's own stops screen
  // and is shown ONLY to the driver role; staff manage drivers via /drivers.
  const role = user?.role;
  const tabs = role === "driver"
    ? [
        { href: "/driver", label: t(lang, "driverView"), Icon: TruckIcon },
        { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
        { href: "/reports", label: t(lang, "more"), Icon: MoreIcon },
      ]
    : role === "merchant"
      ? [
          { href: "/merchant", label: t(lang, "merchant"), Icon: StoreIcon },
          { href: "/", label: t(lang, "shipments"), Icon: BoardIcon },
          { href: "/reports", label: t(lang, "more"), Icon: MoreIcon },
        ]
      : role
        ? [
            { href: "/", label: t(lang, "board"), Icon: BoardIcon },
            { href: "/drivers", label: t(lang, "drivers"), Icon: TruckIcon },
            { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
            { href: "/reports", label: t(lang, "more"), Icon: MoreIcon },
          ]
        : [
            { href: "/", label: t(lang, "board"), Icon: BoardIcon },
            { href: "/cash", label: t(lang, "cash"), Icon: CashIcon },
            { href: "/reports", label: t(lang, "more"), Icon: MoreIcon },
          ];
  return (
    <div className="mx-auto max-w-5xl px-3 pb-28 pt-3 sm:px-5">
      <header className="no-print mb-3 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2">
          <RibbonWIcon className="h-11 w-11" />
          <span className="leading-tight">
            <span className="block text-lg font-black tracking-tight">Wasel <span className="text-coral">واصل</span></span>
            <span className="block text-xs text-navy/50">{user ? `${user.name} · ${user.role.replaceAll("_", " ")}` : "Delivery tracking"}</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {user?.role !== "driver" && (
            <Link href="/merchant" className="pill hidden !bg-white shadow-card sm:inline-flex">{t(lang, "merchant")}</Link>
          )}
          {user && (
            <Link href="/settings" aria-label={t(lang, "settings")} className="pill !bg-white shadow-card">
              <UserIcon className="h-5 w-5" /><span className="hidden sm:inline">{t(lang, "settings")}</span>
            </Link>
          )}
          <button className="pill !bg-white shadow-card" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
            {lang === "en" ? "العربية" : "English"}
          </button>
          {user && (
            <button className="pill hidden !bg-white shadow-card sm:inline-flex"
              onClick={() => { clearAuth(); qc.clear(); router.push("/login"); }}>
              {t(lang, "signOut")}
            </button>
          )}
        </div>
      </header>
      {!user && pathname !== "/login" && (
        <div className="card mb-3 border-2 border-lime2">
          <LoginForm />
        </div>
      )}
      {children}
      <nav aria-label="Main" className="no-print fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-stretch justify-between gap-1 rounded-full bg-navy p-1.5 shadow-nav">
        {tabs.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/"
            : pathname === href || pathname.startsWith(href + "/");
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
