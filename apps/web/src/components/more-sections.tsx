"use client";
/** Sub-screens split out of the old stacked /reports page (Profile Hub).
 *  Same API calls, forms and permissions as before — only the structure
 *  changed: each feature is now its own screen under /more/*. */
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type Currency } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { ChevronIcon } from "@/components/icons";

export interface Tenant {
  id: string; name: string; plan: string; branch: string;
  staff: { id: string; name: string; email: string; role: string }[];
  merchants: { id: string; name: string }[];
}
interface Reports {
  successRate: number; delivered: number; failed: number;
  failureReasons: Record<string, number>;
  drivers: { id: string; name: string; activeStops: number; deliveredToday: number; cashHeld: Record<string, number> }[];
  codAgeing: { trackingNumber: string; merchantName: string; codMinor: number; currency: Currency; days: number }[];
}

export const canManage = (role?: string) => role === "platform_admin" || role === "company_owner";
export const canReport = (role?: string) =>
  !!role && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(role);

export function useTenants() {
  const { token, user } = useUi();
  return useQuery({
    queryKey: ["tenants", user?.id],
    enabled: !!user && canManage(user.role),
    queryFn: () => api<Tenant[]>("/v1/tenants", token),
  });
}
export const realCompanies = (tenants?: Tenant[]) => (tenants ?? []).filter((tn) => tn.id !== "platform");

export function BackToMore() {
  const lang = useUi((s) => s.lang);
  return (
    <Link href="/more" className="pill mb-3 !bg-white shadow-card">
      <ChevronIcon className="h-4 w-4 rotate-180" />{t(lang, "backToMore")}
    </Link>
  );
}

export function ReportsSection() {
  const { lang, token, user } = useUi();
  const reports = useQuery({
    queryKey: ["reports", user?.id], enabled: canReport(user?.role),
    queryFn: () => api<Reports>("/v1/reports", token),
  });
  const r = reports.data;
  if (!canReport(user?.role)) return <p className="card text-navy/50">{t(lang, "noData")}</p>;
  if (!r) return <p className="card text-navy/50">…</p>;
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-[1.6rem] bg-navy p-4 text-white shadow-card"><p className="text-3xl font-black text-lime2">{r.successRate}%</p><p className="text-sm text-white/70">{t(lang, "successRate")}</p></div>
        <div className="card"><p className="text-3xl font-black">{r.delivered}</p><p className="text-sm text-navy/60">{t(lang, "delivered")}</p></div>
        <div className="card"><p className="text-3xl font-black text-coral">{r.failed}</p><p className="text-sm text-navy/60">{t(lang, "failed")}</p></div>
      </div>
      <h2 className="section-title">{t(lang, "failureReasons")}</h2>
      <div className="card space-y-1">
        {Object.entries(r.failureReasons).map(([k, v]) => <p key={k} className="flex justify-between"><span>{k.replaceAll("_", " ")}</span><b>{v}</b></p>)}
        {Object.keys(r.failureReasons).length === 0 && <p className="text-navy/50">{t(lang, "noData")}</p>}
      </div>
      <h2 className="section-title">{t(lang, "drivers")}</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {r.drivers.length === 0 && <p className="card text-navy/50 sm:col-span-3">{t(lang, "noData")}</p>}
        {r.drivers.map((d) => <div key={d.id} className="card"><p className="flex items-center gap-2.5"><span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy font-black text-lime2">{d.name.charAt(0)}</span><b>{d.name}</b></p>
          <p className="text-sm text-navy/60">{d.deliveredToday} {t(lang, "delivered")} · {d.activeStops} active</p>
          <p className="text-sm font-bold">{t(lang, "cashHeld")}: {Object.entries(d.cashHeld).map(([c, v]) => formatMoney(v, c as Currency, lang)).join(" · ") || "₪ 0"}</p></div>)}
      </div>
      <h2 className="section-title">{t(lang, "codAgeing")} ({t(lang, "codAgeingNote")})</h2>
      <div className="card space-y-1 text-sm">
        {r.codAgeing.slice(0, 12).map((a) => <p key={a.trackingNumber} className="flex justify-between gap-2">
          <span>{a.trackingNumber} · {a.merchantName}</span><b>{formatMoney(a.codMinor, a.currency, lang)} · {a.days}d</b></p>)}
        {r.codAgeing.length === 0 && <p className="text-navy/50">{t(lang, "noData")}</p>}
      </div>
    </>
  );
}

export function CompaniesSection() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [company, setCompany] = useState({ name: "", branch: "", ownerName: "", ownerEmail: "", ownerPassword: "" });
  const [msg, setMsg] = useState("");
  const companyMut = useMutation({
    mutationFn: () => post<{ name: string }>("/v1/tenants", token, company),
    onSuccess: (r) => {
      setMsg(`Company created: ${r.name}`);
      setCompany({ name: "", branch: "", ownerName: "", ownerEmail: "", ownerPassword: "" });
      qc.invalidateQueries();
    },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  if (!canManage(user?.role)) return <p className="card text-navy/50">{t(lang, "noData")}</p>;
  return (
    <>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      {companies.length === 0 && <p className="card text-navy/50">{t(lang, "noCompaniesYet")}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className="card mt-3">
          <b>{tn.name}</b> · {tn.branch} · plan {tn.plan}
          <p className="mt-1 text-sm text-navy/60">{t(lang, "merchant")}: {tn.merchants.map((m) => m.name).join(", ") || "—"}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {tn.staff.map((st) => <li key={st.id} className="flex justify-between gap-2"><span>{st.name}</span><span className="text-navy/50">{ROLE_LABEL[st.role]?.[lang] ?? st.role} · {st.email}</span></li>)}
          </ul>
        </section>
      ))}
      {user?.role === "platform_admin" && (
        <form className="card mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); companyMut.mutate(); }}>
          <h3 className="font-black sm:col-span-2">{t(lang, "createCompany")}</h3>
          <input className="input" placeholder={t(lang, "companyName")} required value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} />
          <input className="input" placeholder={t(lang, "branch")} value={company.branch} onChange={(e) => setCompany({ ...company, branch: e.target.value })} />
          <input className="input" placeholder={t(lang, "ownerName")} value={company.ownerName} onChange={(e) => setCompany({ ...company, ownerName: e.target.value })} />
          <input className="input" dir="ltr" type="email" placeholder={t(lang, "ownerEmail")} value={company.ownerEmail} onChange={(e) => setCompany({ ...company, ownerEmail: e.target.value })} />
          <input className="input" dir="ltr" type="password" autoComplete="new-password" placeholder={t(lang, "initialPassword")} minLength={8} value={company.ownerPassword} onChange={(e) => setCompany({ ...company, ownerPassword: e.target.value })} />
          <button className="btn-lime" disabled={companyMut.isPending}>{t(lang, "createCompany")}</button>
        </form>
      )}
    </>
  );
}

export function MerchantsSection() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [merchant, setMerchant] = useState({ name: "", contact: "", tenantId: "" });
  const [msg, setMsg] = useState("");
  const merchantMut = useMutation({
    mutationFn: () => post<{ name: string }>("/v1/merchants", token,
      { ...merchant, tenantId: merchant.tenantId || undefined }),
    onSuccess: (r) => { setMsg(`Merchant added: ${r.name}`); setMerchant({ name: "", contact: "", tenantId: "" }); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  if (!canManage(user?.role)) return <p className="card text-navy/50">{t(lang, "noData")}</p>;
  return (
    <>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className="card mt-3">
          <b>{tn.name}</b>
          <p className="mt-1 text-sm text-navy/60">{tn.merchants.map((m) => m.name).join(", ") || "—"}</p>
        </section>
      ))}
      {companies.length === 0 && <p className="card text-navy/50">{t(lang, "noCompaniesYet")}</p>}
      <form className="card mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); merchantMut.mutate(); }}>
        <h3 className="font-black sm:col-span-2">{t(lang, "addMerchant")}</h3>
        {user?.role === "platform_admin" && (
          <select className="input" required value={merchant.tenantId} onChange={(e) => setMerchant({ ...merchant, tenantId: e.target.value })}>
            <option value="">{t(lang, "companies")}…</option>
            {companies.map((tn) => <option key={tn.id} value={tn.id}>{tn.name}</option>)}
          </select>
        )}
        <input className="input" placeholder={t(lang, "merchantName")} required value={merchant.name} onChange={(e) => setMerchant({ ...merchant, name: e.target.value })} />
        <input className="input" placeholder={t(lang, "contact")} value={merchant.contact} onChange={(e) => setMerchant({ ...merchant, contact: e.target.value })} />
        <button className="btn-navy" disabled={merchantMut.isPending}>{t(lang, "addMerchant")}</button>
      </form>
    </>
  );
}

export function StaffSection() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [invite, setInvite] = useState({ name: "", email: "", role: "driver", password: "", tenantId: "" });
  const [msg, setMsg] = useState("");
  const inviteMut = useMutation({
    mutationFn: () => post<{ note: string }>("/v1/tenants/staff", token,
      { ...invite, tenantId: invite.tenantId || undefined }),
    onSuccess: (r) => { setMsg(r.note); setInvite({ ...invite, password: "" }); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  if (!canManage(user?.role)) return <p className="card text-navy/50">{t(lang, "noData")}</p>;
  return (
    <>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      <h2 className="section-title">{t(lang, "staffList")}</h2>
      {companies.length === 0 && <p className="card text-navy/50">{t(lang, "noCompaniesYet")}</p>}
      {companies.map((tn) => (
        <section key={tn.id} className="card mt-3">
          <b>{tn.name}</b>
          <ul className="mt-2 space-y-1 text-sm">
            {tn.staff.map((st) => <li key={st.id} className="flex justify-between gap-2"><span>{st.name}</span><span className="text-navy/50">{ROLE_LABEL[st.role]?.[lang] ?? st.role} · {st.email}</span></li>)}
            {tn.staff.length === 0 && <li className="text-navy/50">{t(lang, "noData")}</li>}
          </ul>
        </section>
      ))}
      <form className="card mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); inviteMut.mutate(); }}>
        <h3 className="font-black sm:col-span-2">{t(lang, "inviteStaff")}</h3>
        {user?.role === "platform_admin" && (
          <select className="input" value={invite.tenantId} onChange={(e) => setInvite({ ...invite, tenantId: e.target.value })}>
            <option value="">{t(lang, "companies")}…</option>
            {companies.map((tn) => <option key={tn.id} value={tn.id}>{tn.name}</option>)}
          </select>
        )}
        <input className="input" placeholder="Name" required value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} />
        <input className="input" dir="ltr" type="email" placeholder="email@company.ps" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
        <select className="input" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
          {["dispatcher", "accountant", "driver", "company_owner"].map((x) => <option key={x} value={x}>{ROLE_LABEL[x]![lang]}</option>)}
        </select>
        <input className="input" dir="ltr" type="password" autoComplete="new-password" placeholder={t(lang, "initialPassword")} required minLength={8} value={invite.password} onChange={(e) => setInvite({ ...invite, password: e.target.value })} />
        <button className="btn-navy" disabled={inviteMut.isPending}>{t(lang, "inviteStaff")}</button>
      </form>
    </>
  );
}

export function NotificationsSection() {
  const { lang, token, user } = useUi();
  const notifications = useQuery({
    queryKey: ["notifications", user?.id], enabled: !!user,
    queryFn: () => api<{ id: string; channel: string; message: string; createdAt: string }[]>("/v1/notifications", token),
  });
  return (
    <>
      <p className="mb-2 text-sm text-navy/60">{t(lang, "notificationsNote")}</p>
      <div className="card space-y-1.5 text-sm">
        {(notifications.data ?? []).slice(0, 20).map((n) => (
          <p key={n.id}><span className="rounded-full bg-lav px-2 py-0.5 text-xs font-bold">{n.channel}</span> {n.message}</p>
        ))}
        {notifications.data?.length === 0 && <p className="text-navy/50">{t(lang, "noData")}</p>}
      </div>
    </>
  );
}
