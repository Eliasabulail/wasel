"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, toMinor, type Currency, type Shipment } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell, StatusPill } from "@/components/Shell";
import { ArrowIcon, CashIcon, ChartIcon, PackageIcon, PhoneIcon, TruckIcon } from "@/components/icons";
import { cashText, initials, type DriverRow } from "@/lib/drivers";

interface Handover {
  id: string; driverId: string; driverName: string; date: string; currency: Currency;
  expectedMinor: number; receivedMinor?: number; differenceMinor?: number;
  status: string; approverName?: string;
}
interface DriverDetail extends DriverRow {
  canManage: boolean; stops: Shipment[]; history: Shipment[];
  failureReasons: Record<string, number>; handovers: Handover[]; unassigned: Shipment[];
}

export default function DriverDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [edit, setEdit] = useState({ name: "", email: "", phone: "", zone: "", vehicle: "", plate: "" });
  const [newPassword, setNewPassword] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [received, setReceived] = useState<Record<string, string>>({});
  const canRead = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const detail = useQuery({
    queryKey: ["driver-detail", user?.id, id], enabled: canRead,
    queryFn: () => api<DriverDetail>(`/v1/drivers/${id}`, token),
  });
  const d = detail.data;
  useEffect(() => {
    if (d) setEdit({ name: d.name, email: d.email, phone: d.phone, zone: d.zone, vehicle: d.vehicle, plate: d.plate });
  }, [d?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (m: string) => { setMsg(m); qc.invalidateQueries(); };
  const fail = (e: Error) => setMsg(e.message);
  const saveEdit = useMutation({
    mutationFn: () => api(`/v1/drivers/${id}`, token, { method: "PATCH", body: JSON.stringify(edit) }),
    onSuccess: () => { setShowEdit(false); done(t(lang, "saveChanges") + " ✓"); }, onError: fail,
  });
  const toggleActive = useMutation({
    mutationFn: () => post<{ unassignedCount: number; stillWithDriver: number }>(
      `/v1/drivers/${id}/${d?.active ? "deactivate" : "activate"}`, token, {}),
    onSuccess: (r) => done(d?.active
      ? `${t(lang, "deactivate")} ✓ · ${r.unassignedCount} → ${t(lang, "unassignedPool")}${r.stillWithDriver ? ` · ${r.stillWithDriver} ${t(lang, "onRoad")}` : ""}`
      : `${t(lang, "activate")} ✓`),
    onError: fail,
  });
  const resetPw = useMutation({
    mutationFn: () => post(`/v1/drivers/${id}/reset-password`, token, { newPassword }),
    onSuccess: () => { setNewPassword(""); done(t(lang, "passwordResetDone")); }, onError: fail,
  });
  const assign = useMutation({
    mutationFn: () => post<{ results: { ok: boolean; error?: string }[] }>(
      `/v1/drivers/${id}/assign`, token, { shipmentIds: selected }),
    onSuccess: (r) => {
      const ok = r.results.filter((x) => x.ok).length;
      const bad = r.results.filter((x) => !x.ok).map((x) => x.error).join("; ");
      setSelected([]);
      done(`${t(lang, "assign")} ✓ ${ok}${bad ? ` · ${bad}` : ""}`);
    },
    onError: fail,
  });
  const unassign = useMutation({
    mutationFn: (shipmentId: string) => post(`/v1/drivers/${id}/unassign`, token, { shipmentId }),
    onSuccess: () => done(`${t(lang, "removeStop")} ✓`), onError: fail,
  });
  const approve = useMutation({
    mutationFn: (h: Handover) => post(`/v1/handovers/${h.id}/approve`, token, {
      receivedMinor: toMinor(Number(received[h.id] ?? h.expectedMinor / 100), h.currency),
    }),
    onSuccess: () => done(`${t(lang, "approve")} ✓`), onError: fail,
  });
  const canManage = !!d?.canManage;
  const canApprove = !!user && ["accountant", "company_owner", "platform_admin"].includes(user.role);

  return (
    <Shell>
      <Link href="/drivers" className="pill mb-3 !bg-white shadow-card">
        <span className="inline-block rotate-180"><ArrowIcon /></span>{t(lang, "backToDrivers")}
      </Link>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      {detail.isError && <p className="card font-semibold text-red-700" role="alert">{(detail.error as Error).message}</p>}
      {d && (
        <>
          <section className="rounded-[2rem] bg-navy p-5 text-white shadow-card">
            <div className="flex items-start gap-3">
              <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-lime2 text-lg font-black text-navy">
                {initials(d.name)}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="flex flex-wrap items-center gap-2 text-2xl font-black tracking-tight">
                  {d.name}
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${d.active ? "bg-lime2 text-navy" : "bg-white/20 text-white/80"}`}>
                    {d.active ? t(lang, "active") : t(lang, "inactive")}
                  </span>
                </h1>
                <p className="text-sm text-white/70">
                  {[d.tenantName, d.zone, d.vehicle, d.plate].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-white/70" dir="ltr">{d.phone} · {d.email}</p>
                <p className="text-xs text-white/50">
                  {t(lang, "lastActivity")}: {d.lastActivityAt
                    ? new Date(d.lastActivityAt).toLocaleString(lang === "ar" ? "ar-PS" : "en-GB")
                    : t(lang, "never")}
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[
                [String(d.stopsToday), t(lang, "stopsToday")],
                [String(d.deliveredToday), t(lang, "delivered")],
                [`${d.successRate}%`, t(lang, "successRateShort")],
                [cashText(d.cashHeld, lang), t(lang, "cashHeld")],
              ].map(([v, label]) => (
                <div key={label} className="rounded-2xl bg-white/10 p-2">
                  <p className="truncate text-base font-black text-lime2">{v}</p>
                  <p className="text-[11px] font-semibold text-white/60">{label}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {d.phone && (
                <a href={`tel:${d.phone}`} className="btn-lime !min-h-[44px] flex-1 !py-2">
                  <PhoneIcon className="h-5 w-5" />{t(lang, "callDriver")}
                </a>
              )}
              {canManage && (
                <button className="btn-white !min-h-[44px] flex-1 !py-2" onClick={() => setShowEdit((v) => !v)}>
                  {t(lang, "editDriver")}
                </button>
              )}
            </div>
          </section>

          {canManage && showEdit && (
            <form className="card mt-3 grid gap-2 sm:grid-cols-2"
              onSubmit={(e) => { e.preventDefault(); saveEdit.mutate(); }}>
              <h2 className="font-black sm:col-span-2">{t(lang, "editDriver")}</h2>
              <input className="input" placeholder={t(lang, "driverName")} required value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              <input className="input" dir="ltr" type="email" placeholder={t(lang, "driverEmail")} required value={edit.email}
                onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
              <input className="input" dir="ltr" type="tel" placeholder={t(lang, "phone")} required value={edit.phone}
                onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
              <input className="input" placeholder={t(lang, "zone")} value={edit.zone}
                onChange={(e) => setEdit({ ...edit, zone: e.target.value })} />
              <input className="input" placeholder={t(lang, "vehicle")} value={edit.vehicle}
                onChange={(e) => setEdit({ ...edit, vehicle: e.target.value })} />
              <input className="input" placeholder={t(lang, "plate")} value={edit.plate}
                onChange={(e) => setEdit({ ...edit, plate: e.target.value })} />
              <button className="btn-lime sm:col-span-2" disabled={saveEdit.isPending}>{t(lang, "saveChanges")}</button>
            </form>
          )}

          <h2 className="section-title"><TruckIcon className="h-5 w-5 text-navy/50" />{t(lang, "todayStops")} ({d.stops.length})</h2>
          <div className="space-y-2">
            {d.stops.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
            {d.stops.map((s, i) => (
              <div key={s.id} className="card flex items-center gap-3 !p-3">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lav font-black">{i + 1}</span>
                <Link href={`/shipments/${s.id}`} className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <b>{s.trackingNumber}</b><StatusPill status={s.status} />
                  </span>
                  <span className="block truncate text-sm text-navy/60">
                    {s.recipientName} · {s.city}{s.area ? `, ${s.area}` : ""} · {s.merchantName}
                  </span>
                </Link>
                <b className="shrink-0">{s.codMinor > 0 ? formatMoney(s.codMinor, s.currency, lang) : "—"}</b>
                {canManage && ["assigned", "failed_attempt"].includes(s.status) && (
                  <button className="chip shrink-0 bg-coral-light text-[#9a2f14]"
                    disabled={unassign.isPending} onClick={() => unassign.mutate(s.id)}>
                    {t(lang, "removeStop")}
                  </button>
                )}
              </div>
            ))}
          </div>

          {canManage && (
            <>
              <h2 className="section-title"><PackageIcon className="h-5 w-5 text-navy/50" />{t(lang, "assignShipments")} · {t(lang, "unassignedPool")} ({d.unassigned.length})</h2>
              {!d.active && <p className="card mb-2 text-sm font-semibold text-coral">{t(lang, "deactivateNote")}</p>}
              <div className="space-y-2">
                {d.unassigned.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
                {d.unassigned.map((s) => (
                  <label key={s.id} className="card flex cursor-pointer items-center gap-3 !p-3">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#93c41c]" disabled={!d.active}
                      checked={selected.includes(s.id)}
                      onChange={(e) => setSelected(e.target.checked
                        ? [...selected, s.id] : selected.filter((x) => x !== s.id))} />
                    <span className="min-w-0 flex-1">
                      <b>{s.trackingNumber}</b>{" "}
                      <span className="text-sm text-navy/60">{s.recipientName} · {s.city} · {s.zone}</span>
                    </span>
                    <b className="shrink-0">{s.codMinor > 0 ? formatMoney(s.codMinor, s.currency, lang) : "—"}</b>
                  </label>
                ))}
              </div>
              {selected.length > 0 && (
                <button className="btn-lime mt-3 w-full" disabled={assign.isPending || !d.active}
                  onClick={() => assign.mutate()}>
                  {t(lang, "assignSelectedTo")} ({selected.length}) → {d.name}
                </button>
              )}
            </>
          )}

          <h2 className="section-title"><ChartIcon className="h-5 w-5 text-navy/50" />{t(lang, "performance")}</h2>
          <div className="card grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
            {[
              [String(d.totalDelivered), t(lang, "totalDelivered")],
              [String(d.totalFailed), t(lang, "failed")],
              [String(d.attempts), t(lang, "attemptsLabel")],
              [`${d.successRate}%`, t(lang, "successRate")],
            ].map(([v, label]) => (
              <div key={label} className="rounded-2xl bg-lav p-3">
                <p className="text-2xl font-black">{v}</p>
                <p className="text-xs font-semibold text-navy/50">{label}</p>
              </div>
            ))}
            {Object.keys(d.failureReasons).length > 0 && (
              <div className="col-span-2 space-y-1 text-start text-sm sm:col-span-4">
                <p className="font-black">{t(lang, "failureReasons")}</p>
                {Object.entries(d.failureReasons).map(([k, v]) => (
                  <p key={k} className="flex justify-between">
                    <span>{k.replaceAll("_", " ")}</span><b>{v}</b>
                  </p>
                ))}
              </div>
            )}
          </div>

          <h2 className="section-title"><CashIcon className="h-5 w-5 text-navy/50" />{t(lang, "cash")} · {t(lang, "handoversLabel")}</h2>
          <div className="card mb-2 flex items-center justify-between">
            <span className="font-semibold">{t(lang, "cashHeld")}</span>
            <b className="text-lg">{cashText(d.cashHeld, lang)}</b>
          </div>
          <div className="space-y-2">
            {d.handovers.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
            {d.handovers.map((h) => (
              <div key={h.id} className="card">
                <p className="flex flex-wrap items-center gap-2">
                  <b className="flex-1">{h.date}</b>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${h.status === "approved" ? "bg-lime2/40" : h.status === "pending" ? "bg-amber-100" : "bg-red-100"}`}>
                    {h.status === "pending" ? t(lang, "pending") : h.status === "approved" ? t(lang, "approved") : h.status}
                  </span>
                </p>
                <p className="mt-1 text-sm text-navy/70">
                  {t(lang, "expected")}: <b>{formatMoney(h.expectedMinor, h.currency, lang)}</b>
                  {h.receivedMinor !== undefined && <> · {t(lang, "received")}: <b>{formatMoney(h.receivedMinor, h.currency, lang)}</b>
                    {h.approverName ? ` · ${h.approverName}` : ""}</>}
                </p>
                {h.status === "pending" && canApprove && (
                  <div className="mt-2 flex gap-2">
                    <input className="input" dir="ltr" inputMode="decimal"
                      placeholder={String(h.expectedMinor / 100)}
                      value={received[h.id] ?? ""}
                      onChange={(e) => setReceived({ ...received, [h.id]: e.target.value })} />
                    <button className="btn-lime shrink-0" disabled={approve.isPending}
                      onClick={() => approve.mutate(h)}>{t(lang, "approve")}</button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <h2 className="section-title"><PackageIcon className="h-5 w-5 text-navy/50" />{t(lang, "historyLabel")}</h2>
          <div className="space-y-2">
            {d.history.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
            {d.history.map((s) => (
              <Link key={s.id} href={`/shipments/${s.id}`} className="card flex items-center gap-3 !p-3">
                <span className="min-w-0 flex-1">
                  <b>{s.trackingNumber}</b>{" "}
                  <span className="text-sm text-navy/60">
                    {STATUS_LABEL[s.status]?.[lang] ?? s.status} · {s.recipientName} · {s.city}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-navy/50">
                  {new Date(s.updatedAt).toLocaleDateString(lang === "ar" ? "ar-PS" : "en-GB")}
                </span>
              </Link>
            ))}
          </div>

          {canManage && (
            <section className="card mt-6 space-y-3">
              <div>
                <h2 className="font-black">{t(lang, "resetPassword")}</h2>
                <p className="text-sm text-navy/60">{t(lang, "resetPasswordNote")}</p>
                <div className="mt-2 flex gap-2">
                  <input className="input" dir="ltr" type="password" autoComplete="new-password"
                    placeholder={t(lang, "newPassword")} minLength={8} value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)} />
                  <button className="btn-navy shrink-0" disabled={resetPw.isPending || newPassword.length < 8}
                    onClick={() => resetPw.mutate()}>{t(lang, "resetPassword")}</button>
                </div>
              </div>
              <div className="border-t border-navy/10 pt-3">
                <p className="text-sm text-navy/60">{t(lang, "deactivateNote")}</p>
                <button className={d.active ? "btn-coral mt-2 w-full" : "btn-lime mt-2 w-full"}
                  disabled={toggleActive.isPending} onClick={() => toggleActive.mutate()}>
                  {d.active ? t(lang, "deactivate") : t(lang, "activate")} · {d.name}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </Shell>
  );
}
