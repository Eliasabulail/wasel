"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type Shipment } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { RoleSwitcher, Shell, StatusPill } from "@/components/Shell";

interface Board {
  branch: string; total: number; delivered: number; onRoad: number; waiting: number; failed: number;
  needsYou: { kind: string; count: number; title: string; detail: string; action: string; shipmentId?: string; handoverId?: string }[];
  conflicts: { id: string; detail: string }[];
}
interface DriverRow { id: string; name: string; activeStops: number; deliveredToday: number; cashHeld: Record<string, number> }

export default function BoardPage() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [status, setStatus] = useState(""); const [zone, setZone] = useState("");
  const [driverId, setDriverId] = useState(""); const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]); const [assignTo, setAssignTo] = useState("");
  const [csv, setCsv] = useState(""); const [msg, setMsg] = useState("");
  const canBoard = user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);

  const board = useQuery({ queryKey: ["board", user?.id], enabled: !!canBoard, queryFn: () => api<Board>("/v1/board", token) });
  const drivers = useQuery({ queryKey: ["drivers", user?.id], enabled: !!user, queryFn: () => api<DriverRow[]>("/v1/drivers", token) });
  const qs = new URLSearchParams({ limit: "60", ...(status && { status }), ...(zone && { zone }), ...(driverId && { driverId }), ...(search && { search }) });
  const shipments = useQuery({
    queryKey: ["shipments", user?.id, qs.toString()], enabled: !!user,
    queryFn: () => api<{ items: Shipment[]; total: number }>(`/v1/shipments?${qs}`, token),
  });
  const assign = useMutation({
    mutationFn: () => post("/v1/assignments", token, { shipmentIds: selected, driverId: assignTo }),
    onSuccess: () => { setSelected([]); qc.invalidateQueries(); setMsg("Assigned."); },
    onError: (e: Error) => setMsg(e.message),
  });
  const importCsv = useMutation({
    mutationFn: () => post<{ created: string[]; errors: string[] }>("/v1/shipments/import", token, { csv }),
    onSuccess: (r) => { qc.invalidateQueries(); setMsg(`Created ${r.created.join(", ") || "none"}. ${r.errors.join(" ")}`); },
    onError: (e: Error) => setMsg(e.message),
  });

  const b = board.data;
  const totalBar = Math.max(1, (b?.delivered ?? 0) + (b?.onRoad ?? 0) + (b?.waiting ?? 0));
  const today = new Date().toLocaleDateString(lang === "ar" ? "ar-PS" : "en-GB", { weekday: "long" });

  return (
    <Shell>
      {canBoard && b && (
        <>
          <section className="rounded-[2rem] bg-navy p-5 text-white shadow-card">
            <p className="text-sm text-white/60">{today} · {b.branch}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight">
              <span className="text-lime2">{b.delivered}</span> {t(lang, "parcelsLanded")}
            </h1>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-white/10" dir="ltr">
              <div className="bg-lime2" style={{ width: `${(b.delivered / totalBar) * 100}%` }} />
              <div className="bg-violet2" style={{ width: `${(b.onRoad / totalBar) * 100}%` }} />
              <div className="bg-coral" style={{ width: `${(b.waiting / totalBar) * 100}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-xs text-white/70">
              <span>{b.delivered} {t(lang, "delivered")}</span>
              <span>{b.onRoad} {t(lang, "onRoad")}</span>
              <span>{b.waiting} {t(lang, "waiting")}</span>
            </div>
          </section>

          <h2 className="mb-2 mt-5 font-black">{t(lang, "needsYou")}</h2>
          <div className="space-y-2">
            {b.needsYou.map((n, i) => (
              <div key={i} className="card flex items-center gap-3 !p-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl font-black ${n.kind === "handover" ? "bg-lime2/50" : n.kind === "failed" ? "bg-amber-100" : "bg-coral-light"}`}>
                  {n.kind === "handover" ? "₪" : n.kind === "failed" ? "!" : n.count}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{n.title}</span>
                  <span className="block truncate text-sm text-navy/50">{n.detail}</span>
                </span>
                <Link className="text-sm font-bold" href={n.kind === "handover" ? "/cash" : n.shipmentId ? `/shipments/${n.shipmentId}` : "#shipments"}>
                  {n.kind === "handover" ? t(lang, "approve") : n.kind === "unassigned" ? t(lang, "assign") : n.action} ›
                </Link>
              </div>
            ))}
            {b.conflicts.map((c) => (
              <div key={c.id} className="card border-2 border-coral !p-3 text-sm"><b>Sync conflict:</b> {c.detail}</div>
            ))}
          </div>
        </>
      )}

      {user && !canBoard && <div className="card"><RoleSwitcher /></div>}
      {canBoard && (
        <Link href="/shipments/new" className="btn-coral mt-4 block">{t(lang, "newShipment")}</Link>
      )}

      {user && (
        <section id="shipments" className="mt-6">
          <h2 className="mb-2 font-black">{t(lang, "shipments")} ({shipments.data?.total ?? 0})</h2>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <input className="input col-span-2" placeholder={t(lang, "search")} value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t(lang, "allStatuses")}</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v[lang]}</option>)}
            </select>
            <select className="input" value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value="">Zone</option>
              {["Ramallah", "Al-Tira", "Bethlehem", "Hebron", "Nablus", "Jerusalem area"].map((z) => <option key={z}>{z}</option>)}
            </select>
            <select className="input" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">{t(lang, "drivers")}</option>
              {(drivers.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          {canBoard && selected.length > 0 && (
            <div className="card mb-3 flex flex-wrap items-center gap-2 border-2 border-lime2">
              <b>{selected.length} selected</b>
              <select className="input !w-auto flex-1" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                <option value="">{t(lang, "selectDriver")}</option>
                {(drivers.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <button className="btn-lime" disabled={!assignTo} onClick={() => assign.mutate()}>{t(lang, "bulkAssign")}</button>
            </div>
          )}
          {msg && <p className="mb-2 rounded-2xl bg-lime2/30 px-4 py-2 text-sm font-semibold">{msg}</p>}

          <div className="space-y-2">
            {(shipments.data?.items ?? []).map((s) => (
              <div key={s.id} className="card flex items-center gap-3 !p-3">
                {canBoard && ["created", "assigned", "failed_attempt"].includes(s.status) && (
                  <input type="checkbox" className="h-5 w-5 accent-[#93c41c]" checked={selected.includes(s.id)}
                    onChange={(e) => setSelected(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id))} />
                )}
                <Link href={`/shipments/${s.id}`} className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <b>{s.trackingNumber}</b><StatusPill status={s.status} />
                  </span>
                  <span className="block truncate text-sm text-navy/60">
                    {s.recipientName} · {s.city}{s.area ? `, ${s.area}` : ""} · {s.merchantName}
                    {s.driverName ? ` · ${s.driverName}` : ""}
                  </span>
                </Link>
                <span className="text-end font-black">
                  {s.codMinor > 0 ? formatMoney(s.codMinor, s.currency, lang) : "—"}
                  <span className="block text-xs font-semibold text-navy/40">{t(lang, "fee")} {formatMoney(s.deliveryFeeMinor, s.currency, lang)}</span>
                </span>
              </div>
            ))}
            {shipments.data && shipments.data.items.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
          </div>

          <h3 className="mb-2 mt-6 font-black">{t(lang, "drivers")}</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {(drivers.data ?? []).map((d) => (
              <div key={d.id} className="card">
                <b>{d.name}</b>
                <p className="text-sm text-navy/60">{d.activeStops} active · {d.deliveredToday} {t(lang, "delivered")}</p>
                <p className="text-sm font-bold">{t(lang, "cashHeld")}: {Object.entries(d.cashHeld).map(([c, v]) => formatMoney(v, c as never, lang)).join(" · ") || "₪ 0"}</p>
              </div>
            ))}
          </div>

          {canBoard && (
            <details className="card mt-4">
              <summary className="cursor-pointer font-black">{t(lang, "importCsv")}</summary>
              <p className="mt-2 text-sm text-navy/60">Header: recipientName,recipientPhone,city,area,landmark,zone,weightKg,codMinor,currency,serviceType</p>
              <textarea className="input mt-2 h-28 font-mono text-sm" dir="ltr" value={csv} onChange={(e) => setCsv(e.target.value)}
                placeholder={"recipientName,recipientPhone,city,codMinor\nOmar S.,+970599000000,Ramallah,8500"} />
              <button className="btn-navy mt-2" onClick={() => importCsv.mutate()}>{t(lang, "importCsv")}</button>
            </details>
          )}
        </section>
      )}
    </Shell>
  );
}
