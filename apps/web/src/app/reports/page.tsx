"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type Currency } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { RoleSwitcher, Shell } from "@/components/Shell";
import { ChartIcon } from "@/components/icons";

interface Reports {
  successRate: number; delivered: number; failed: number;
  failureReasons: Record<string, number>;
  drivers: { id: string; name: string; activeStops: number; deliveredToday: number; cashHeld: Record<string, number> }[];
  codAgeing: { trackingNumber: string; merchantName: string; codMinor: number; currency: Currency; days: number }[];
}
interface Tenant { id: string; name: string; plan: string; branch: string; staff: { id: string; name: string; email: string; role: string }[]; merchants: { id: string; name: string }[] }

export default function ReportsPage() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [invite, setInvite] = useState({ name: "", email: "", role: "driver" });
  const [msg, setMsg] = useState("");
  const canReport = user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const reports = useQuery({ queryKey: ["reports", user?.id], enabled: !!canReport, queryFn: () => api<Reports>("/v1/reports", token) });
  const notifications = useQuery({ queryKey: ["notifications", user?.id], enabled: !!user, queryFn: () => api<{ id: string; channel: string; message: string; createdAt: string }[]>("/v1/notifications", token) });
  const tenants = useQuery({ queryKey: ["tenants", user?.id], enabled: !!user && ["platform_admin", "company_owner"].includes(user.role), queryFn: () => api<Tenant[]>("/v1/tenants", token) });
  const inviteMut = useMutation({
    mutationFn: () => post<{ note: string }>("/v1/tenants/staff", token, invite),
    onSuccess: (r) => { setMsg(r.note); qc.invalidateQueries(); }, onError: (e: Error) => setMsg(e.message),
  });
  const r = reports.data;

  return (
    <Shell>
      <h1 className="page-title flex items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-lime2"><ChartIcon /></span>{t(lang, "more")} · {t(lang, "reports")}</h1>
      <div className="card mb-3"><RoleSwitcher /></div>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      {r && (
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
            {r.drivers.map((d) => <div key={d.id} className="card"><p className="flex items-center gap-2.5"><span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy font-black text-lime2">{d.name.charAt(0)}</span><b>{d.name}</b></p>
              <p className="text-sm text-navy/60">{d.deliveredToday} {t(lang, "delivered")} · {d.activeStops} active</p>
              <p className="text-sm font-bold">{t(lang, "cashHeld")}: {Object.entries(d.cashHeld).map(([c, v]) => formatMoney(v, c as Currency, lang)).join(" · ") || "₪ 0"}</p></div>)}
          </div>
          <h2 className="section-title">{t(lang, "codAgeing")} (delivered, not settled)</h2>
          <div className="card space-y-1 text-sm">
            {r.codAgeing.slice(0, 12).map((a) => <p key={a.trackingNumber} className="flex justify-between gap-2">
              <span>{a.trackingNumber} · {a.merchantName}</span><b>{formatMoney(a.codMinor, a.currency, lang)} · {a.days}d</b></p>)}
            {r.codAgeing.length === 0 && <p className="text-navy/50">{t(lang, "noData")}</p>}
          </div>
        </>
      )}

      {(tenants.data ?? []).map((tn) => (
        <section key={tn.id} className="card mt-4">
          <b>{tn.name}</b> · {tn.branch} · plan {tn.plan}
          <p className="mt-1 text-sm text-navy/60">Merchants: {tn.merchants.map((m) => m.name).join(", ") || "—"}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {tn.staff.map((s) => <li key={s.id} className="flex justify-between gap-2"><span>{s.name}</span><span className="text-navy/50">{s.role.replaceAll("_", " ")} · {s.email}</span></li>)}
          </ul>
        </section>
      ))}
      {user && ["company_owner", "platform_admin"].includes(user.role) && (
        <form className="card mt-3 grid gap-2 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); inviteMut.mutate(); }}>
          <input className="input" placeholder="Name" required value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} />
          <input className="input" dir="ltr" placeholder="email@company.ps" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
          <select className="input" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
            {["dispatcher", "accountant", "driver", "company_owner"].map((x) => <option key={x}>{x}</option>)}
          </select>
          <button className="btn-navy">Invite staff</button>
        </form>
      )}

      <h2 className="section-title">{t(lang, "notifications")}</h2>
      <p className="mb-2 text-sm text-navy/60">In-app log is live. Email/push entries are honest stubs — logged, not sent — until a provider is wired (iPhone web push also needs home-screen install).</p>
      <div className="card space-y-1.5 text-sm">
        {(notifications.data ?? []).slice(0, 20).map((n) => (
          <p key={n.id}><span className="rounded-full bg-lav px-2 py-0.5 text-xs font-bold">{n.channel}</span> {n.message}</p>
        ))}
        {notifications.data?.length === 0 && <p className="text-navy/50">{t(lang, "noData")}</p>}
      </div>
    </Shell>
  );
}
