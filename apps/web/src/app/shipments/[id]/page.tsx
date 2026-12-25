"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { formatMoney, TRANSITIONS, type Shipment, type ShipmentEvent } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell, StatusPill } from "@/components/Shell";
import { RibbonWIcon } from "@/components/Logo";

type Detail = Shipment & { proofCode?: string; events: ShipmentEvent[] };

export default function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [qr, setQr] = useState(""); const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: ["shipment", id, user?.id], enabled: !!user, queryFn: () => api<Detail>(`/v1/shipments/${id}`, token) });
  const s = q.data;
  useEffect(() => {
    if (s) QRCode.toDataURL(`${window.location.origin}/track/${s.trackingToken}`, { width: 320, margin: 1 }).then(setQr).catch(() => {});
  }, [s?.trackingToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const transition = useMutation({
    mutationFn: (to: string) => post(`/v1/shipments/${id}/transitions`, token, {
      to, failureReason: to === "failed_attempt" ? "no_answer" : undefined,
      proofType: to === "delivered" ? "code" : undefined, proofCode: s?.proofCode,
      collectedMinor: to === "delivered" ? s?.codMinor : undefined,
    }),
    onSuccess: () => { qc.invalidateQueries(); setMsg("Saved."); },
    onError: (e: Error) => setMsg(e.message),
  });
  const saveEdit = useMutation({
    mutationFn: () => api(`/v1/shipments/${id}`, token, { method: "PATCH", body: JSON.stringify(edit) }),
    onSuccess: () => { qc.invalidateQueries(); setMsg("Saved."); },
    onError: (e: Error) => setMsg(e.message),
  });

  return (
    <Shell>
      {q.error && <div className="card text-red-600">{(q.error as Error).message}</div>}
      {s && (
        <div className="grid gap-3 md:grid-cols-2">
          <section className="card">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight">{s.trackingNumber}</h1><StatusPill status={s.status} />
            </div>
            <dl className="mt-3 space-y-1.5 text-[15px]">
              <div><dt className="inline font-bold">{t(lang, "recipient")}: </dt><dd className="inline">{s.recipientName} · <span dir="ltr">{s.recipientPhone}</span></dd></div>
              <div><dt className="inline font-bold">{t(lang, "city")}: </dt><dd className="inline">{s.city}, {s.area} — {s.landmark}</dd></div>
              <div><dt className="inline font-bold">{t(lang, "merchant")}: </dt><dd className="inline">{s.merchantName}{s.externalOrderId ? ` · ${s.externalOrderId}` : ""}</dd></div>
              <div><dt className="inline font-bold">COD: </dt><dd className="inline">{formatMoney(s.codMinor, s.currency, lang)}
                {s.collectedMinor !== undefined ? ` (${t(lang, "collected")} ${formatMoney(s.collectedMinor, s.collectedCurrency ?? s.currency, lang)})` : ""}</dd></div>
              <div><dt className="inline font-bold">{t(lang, "fee")}: </dt><dd className="inline">{formatMoney(s.deliveryFeeMinor, s.currency, lang)} · {s.zone} · {s.serviceType} · {s.weightKg}kg</dd></div>
              <div><dt className="inline font-bold">{t(lang, "drivers")}: </dt><dd className="inline">{s.driverName ?? "—"} · {t(lang, "attempts")}: {s.attempts}/3</dd></div>
              {s.proofCode && <div><dt className="inline font-bold">{t(lang, "deliveryCode")}: </dt><dd className="inline" dir="ltr">{s.proofCode}</dd></div>}
              <div><dt className="inline font-bold">Tracking link: </dt>
                <dd className="inline break-all"><Link className="underline" href={`/track/${s.trackingToken}`}>/track/{s.trackingToken.slice(0, 18)}…</Link></dd></div>
            </dl>
            {msg && <p className="msg-ok mt-3" role="status">{msg}</p>}
            <div className="no-print mt-4 flex flex-wrap gap-2">
              {TRANSITIONS[s.status].map((to) => (
                <button key={to} className={to === "cancelled" ? "pill !bg-coral-light" : "pill"} onClick={() => transition.mutate(to)}>
                  → {STATUS_LABEL[to]?.[lang] ?? to}
                </button>
              ))}
            </div>
            {["created", "assigned"].includes(s.status) && (
              <div className="no-print mt-4 grid gap-2 border-t border-navy/10 pt-3">
                <input className="input" placeholder={t(lang, "landmark")} defaultValue={s.landmark} onChange={(e) => setEdit({ ...edit, landmark: e.target.value })} />
                <input className="input" placeholder={t(lang, "notes")} defaultValue={s.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
                <button className="btn-navy" onClick={() => saveEdit.mutate()}>{t(lang, "save")}</button>
              </div>
            )}
            <h2 className="section-title">{t(lang, "history")}</h2>
            <ol className="space-y-2 text-sm">
              {s.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 border-b border-navy/5 pb-1">
                  <span><b>{STATUS_LABEL[e.to]?.[lang] ?? e.to}</b> · {e.actorName}{e.reason ? ` · ${e.reason}` : ""}</span>
                  <span className="shrink-0 text-navy/50">{new Date(e.createdAt).toLocaleString(lang === "ar" ? "ar-PS" : "en-GB")}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="card h-fit !border-2 !border-navy text-center" id="label">
            <p className="flex items-center gap-2 font-black tracking-tight"><RibbonWIcon className="h-7 w-7" />Wasel <span className="text-coral">واصل</span> · {s.merchantName}</p>
            <p className="mt-1 text-3xl font-black tracking-wide">{s.trackingNumber}</p>
            {qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt={`QR ${s.trackingNumber}`} className="mx-auto my-3 h-44 w-44" />}
            <p className="font-bold">{s.recipientName}</p>
            <p dir="ltr">{s.recipientPhone}</p>
            <p>{s.city} · {s.area} · {s.landmark}</p>
            {s.codMinor > 0 && <p className="mt-2 inline-block rounded-full bg-navy px-4 py-1.5 font-black text-lime2">
              COD {formatMoney(s.codMinor, s.currency, lang)}</p>}
            <button className="btn-lime no-print mt-4 block w-full" onClick={() => window.print()}>{t(lang, "printLabel")}</button>
          </section>
        </div>
      )}
    </Shell>
  );
}
