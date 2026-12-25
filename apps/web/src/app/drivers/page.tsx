"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type Currency } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell } from "@/components/Shell";
import { PhoneIcon, TruckIcon } from "@/components/icons";
import { cashText, initials, type DriverRow } from "@/lib/drivers";

export default function DriversPage() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [zone, setZone] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", zone: "", vehicle: "", plate: "", tenantId: "",
  });
  const canRead = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const canManage = !!user && ["platform_admin", "company_owner", "dispatcher"].includes(user.role);
  const qs = new URLSearchParams({
    ...(search && { search }), ...(status && { status }),
    ...(zone && { zone }), ...(tenantId && { tenantId }),
  });
  const drivers = useQuery({
    queryKey: ["drivers-admin", user?.id, qs.toString()], enabled: canRead,
    queryFn: () => api<DriverRow[]>(`/v1/drivers?${qs}`, token),
  });
  const tenants = useQuery({
    queryKey: ["tenants", user?.id],
    enabled: !!user && user.role === "platform_admin",
    queryFn: () => api<{ id: string; name: string }[]>("/v1/tenants", token),
  });
  const companies = (tenants.data ?? []).filter((tn) => tn.id !== "platform");
  const zones = [...new Set((drivers.data ?? []).map((d) => d.zone).filter(Boolean))];
  const create = useMutation({
    mutationFn: () => post<DriverRow>("/v1/drivers", token,
      { ...form, tenantId: form.tenantId || undefined }),
    onSuccess: () => {
      setMsg(t(lang, "driverCreated"));
      setForm({ name: "", email: "", phone: "", password: "", zone: "", vehicle: "", plate: "", tenantId: "" });
      setShowForm(false);
      qc.invalidateQueries();
    },
    onError: (e: Error) => setMsg(e.message),
  });
  const rows = drivers.data ?? [];

  return (
    <Shell>
      <div className="mb-3 flex items-center gap-2">
        <h1 className="page-title !mb-0 flex flex-1 items-center gap-2.5">
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-lime2"><TruckIcon /></span>
          {t(lang, "drivers")}
        </h1>
        {canManage && (
          <button className="btn-coral !px-4 !py-2" onClick={() => setShowForm((v) => !v)}>
            + {t(lang, "addDriver")}
          </button>
        )}
      </div>
      {user?.role === "accountant" && <p className="card mb-3 text-sm">{t(lang, "readOnlyNote")}</p>}
      {msg && <p className="msg-ok" role="status">{msg}</p>}

      {canManage && showForm && (
        <form className="card mb-3 grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <h2 className="font-black sm:col-span-2">{t(lang, "createDriver")}</h2>
          {user?.role === "platform_admin" && (
            companies.length ? (
              <select className="input sm:col-span-2" required value={form.tenantId}
                onChange={(e) => setForm({ ...form, tenantId: e.target.value })}>
                <option value="">{t(lang, "company")}…</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : <p className="text-sm font-semibold text-coral sm:col-span-2">{t(lang, "selectCompanyFirst")}</p>
          )}
          <input className="input" placeholder={t(lang, "driverName")} required value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" dir="ltr" type="email" placeholder={t(lang, "driverEmail")} required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="input" dir="ltr" type="tel" placeholder={t(lang, "phone")} required value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input className="input" dir="ltr" type="password" autoComplete="new-password"
            placeholder={t(lang, "initialPassword")} required minLength={8} value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <input className="input" placeholder={t(lang, "zone")} value={form.zone}
            onChange={(e) => setForm({ ...form, zone: e.target.value })} />
          <input className="input" placeholder={t(lang, "vehicle")} value={form.vehicle}
            onChange={(e) => setForm({ ...form, vehicle: e.target.value })} />
          <input className="input" placeholder={t(lang, "plate")} value={form.plate}
            onChange={(e) => setForm({ ...form, plate: e.target.value })} />
          <button className="btn-lime" disabled={create.isPending}>{t(lang, "createDriver")}</button>
        </form>
      )}

      <div className="mb-3 grid gap-2 sm:grid-cols-4">
        <input className="input sm:col-span-2" placeholder={t(lang, "searchDrivers")} value={search}
          onChange={(e) => setSearch(e.target.value)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t(lang, "allDrivers")}</option>
          <option value="active">{t(lang, "active")}</option>
          <option value="inactive">{t(lang, "inactive")}</option>
        </select>
        {user?.role === "platform_admin" ? (
          <select className="input" value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
            <option value="">{t(lang, "allCompanies")}</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : (
          <select className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
            <option value="">{t(lang, "zone")}</option>
            {zones.map((z) => <option key={z}>{z}</option>)}
          </select>
        )}
      </div>

      {drivers.isError && (
        <p className="card font-semibold text-red-700" role="alert">{(drivers.error as Error).message}</p>
      )}
      {drivers.data && rows.length === 0 && (
        <div className="card text-center">
          <p className="text-navy/60">{t(lang, "noDriversYet")}</p>
          {canManage && (
            <button className="btn-lime mt-3" onClick={() => setShowForm(true)}>+ {t(lang, "addDriver")}</button>
          )}
        </div>
      )}
      <div className="grid gap-2 lg:grid-cols-2">
        {rows.map((d) => (
          <article key={d.id} className={`card min-w-0 ${d.active ? "" : "opacity-70"}`}>
            <div className="flex items-start gap-3">
              <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-navy font-black text-lime2">
                {initials(d.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <Link href={`/drivers/${d.id}`} className="font-black">{d.name}</Link>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${d.active ? "bg-lime2/40" : "bg-navy/10 text-navy/60"}`}>
                    {d.active ? t(lang, "active") : t(lang, "inactive")}
                  </span>
                </p>
                <p className="truncate text-sm text-navy/60">
                  {[d.zone, d.vehicle, d.plate, user?.role === "platform_admin" ? d.tenantName : ""]
                    .filter(Boolean).join(" · ") || d.tenantName}
                </p>
                <p className="text-sm text-navy/60" dir="ltr">{d.phone || d.email}</p>
              </div>
              {d.phone && (
                <a href={`tel:${d.phone}`} aria-label={`${t(lang, "callDriver")} ${d.name}`}
                  className="pill shrink-0 !px-3"><PhoneIcon className="h-5 w-5" /></a>
              )}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              <div className="min-w-0 rounded-2xl bg-lav p-2">
                <p className="text-lg font-black">{d.stopsToday}</p>
                <p className="text-[11px] font-semibold text-navy/50">{t(lang, "stopsToday")}</p>
              </div>
              <div className="min-w-0 rounded-2xl bg-lav p-2">
                <p className="text-lg font-black">{d.deliveredToday}</p>
                <p className="text-[11px] font-semibold text-navy/50">{t(lang, "delivered")}</p>
              </div>
              <div className="min-w-0 rounded-2xl bg-lav p-2">
                <p className="text-lg font-black">{d.successRate}%</p>
                <p className="text-[11px] font-semibold text-navy/50">{t(lang, "successRateShort")}</p>
              </div>
              <div className="min-w-0 rounded-2xl bg-lav p-2">
                <p className="truncate text-sm font-black leading-7">{cashText(d.cashHeld, lang)}</p>
                <p className="text-[11px] font-semibold text-navy/50">{t(lang, "cashHeld")}</p>
              </div>
            </div>
            <p className="mt-2 truncate text-xs text-navy/50">
              {t(lang, "todayStopsLabel")}: {d.assignedToday} {t(lang, "assignedLabel")} ·{" "}
              {d.deliveredToday} {t(lang, "delivered")} · {d.failedToday} {t(lang, "failed")} ·{" "}
              {t(lang, "lastActivity")}: {d.lastActivityAt
                ? new Date(d.lastActivityAt).toLocaleString(lang === "ar" ? "ar-PS" : "en-GB")
                : t(lang, "never")}
            </p>
          </article>
        ))}
      </div>
    </Shell>
  );
}
