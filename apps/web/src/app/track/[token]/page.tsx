"use client";
import { use, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { formatMoney } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

interface Track {
  trackingNumber: string; merchantName: string; companyName: string; status: string; city: string;
  codMinor: number; currency: "ILS" | "JOD" | "USD"; driverName?: string; driverPhone?: string;
  deliveryCode?: string; events: { to: string; createdAt: string }[];
}
export default function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { lang, setLang } = useUi();
  const [sent, setSent] = useState(false);
  const q = useQuery({ queryKey: ["track", token], queryFn: () => api<Track>(`/v1/public/track/${token}`), refetchInterval: 15000 });
  const change = useMutation({
    mutationFn: () => post(`/v1/public/track/${token}/change-time`, null, { note: "Recipient asked to change delivery time" }),
    onSuccess: () => setSent(true),
  });
  const d = q.data;
  const steps = [
    { key: "created", label: t(lang, "orderPlaced") },
    { key: "picked_up", label: t(lang, "pickedUp") },
    { key: "out_for_delivery", label: t(lang, "onTheWay") },
    { key: "delivered", label: t(lang, "atYourDoor") },
  ];
  const order = ["created", "assigned", "picked_up", "at_hub", "out_for_delivery", "delivered"];
  const reached = d ? order.indexOf(d.status) : -1;
  const stepReached = [0, 2, 4, 5];
  const headline = d?.status === "delivered" ? (lang === "ar" ? "تم التسليم" : "Delivered")
    : d?.status === "out_for_delivery" ? t(lang, "almostDoor")
    : d?.status === "failed_attempt" ? (lang === "ar" ? "سنحاول مرة أخرى" : "We will try again")
    : t(lang, "onTheWay");

  return (
    <main className="mx-auto max-w-md px-3 py-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-black">Wasel <span className="text-coral">واصل</span></p>
        <button className="pill" onClick={() => setLang(lang === "en" ? "ar" : "en")}>{lang === "en" ? "العربية" : "English"}</button>
      </div>
      {q.isLoading && <div className="card">…</div>}
      {q.error && <div className="card text-red-600">{(q.error as Error).message}</div>}
      {d && (
        <>
          <section className="rounded-[2rem] bg-coral p-5 text-navy shadow-card">
            <p className="text-sm font-semibold">{d.trackingNumber} · {t(lang, "from")} {d.merchantName}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight">{headline}</h1>
            <svg viewBox="0 0 320 90" className="mt-3 w-full" style={{ direction: "ltr" }} aria-hidden>
              <path d="M10 70 C 90 20, 170 90, 250 45 S 300 25, 310 30" fill="none" stroke="#141433" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />
              <circle cx="10" cy="70" r="6" fill="#141433" />
              <rect x="228" y="38" width="34" height="26" rx="6" fill="#b8e62e" stroke="#141433" strokeWidth="3" transform="rotate(-8 245 51)" />
              <circle cx="310" cy="30" r="8" fill="#fff" stroke="#141433" strokeWidth="3" />
            </svg>
            <p className="text-sm font-semibold">{d.companyName} · {d.city}</p>
          </section>

          <section className="card mt-3 space-y-3">
            {steps.map((s, i) => {
              const done = reached > stepReached[i]! || (i === 3 && d.status === "delivered");
              const active = reached === stepReached[i] || (i === 2 && d.status === "out_for_delivery");
              const ev = d.events.filter((e) => e.to === s.key).pop();
              return (
                <div key={s.key} className="flex items-center gap-3">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 font-black ${done ? "border-lime2 bg-lime2" : active ? "border-coral bg-coral text-white" : "border-navy/20 text-transparent"}`}>
                    {done ? "✓" : "•"}
                  </span>
                  <b className="flex-1">{s.label}</b>
                  <span className="text-sm text-navy/50">
                    {ev ? new Date(ev.createdAt).toLocaleString(lang === "ar" ? "ar-PS" : "en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : ""}
                  </span>
                </div>
              );
            })}
          </section>

          {d.codMinor > 0 && d.status !== "delivered" && (
            <section className="mt-3 flex items-center justify-between rounded-[1.6rem] bg-navy p-5 text-white">
              <span><b className="block">{t(lang, "haveReady")}</b><span className="text-sm text-white/60">{t(lang, "cod")}</span></span>
              <b className="text-2xl text-lime2">{formatMoney(d.codMinor, d.currency, lang)}</b>
            </section>
          )}
          {d.deliveryCode && (
            <section className="card mt-3 text-center">
              <p className="text-sm text-navy/60">{t(lang, "deliveryCode")}</p>
              <p className="text-4xl font-black tracking-[.3em]" dir="ltr">{d.deliveryCode}</p>
            </section>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {d.driverPhone
              ? <a className="btn-navy" href={`tel:${d.driverPhone}`}>{t(lang, "call")} {d.driverName}</a>
              : <span className="btn-navy opacity-50">{t(lang, "call")}</span>}
            <button className="rounded-full bg-white px-5 py-3 font-bold shadow-card" onClick={() => change.mutate()}>
              {t(lang, "changeTime")}
            </button>
          </div>
          {sent && <p className="mt-3 rounded-2xl bg-lime2/30 px-4 py-2 text-center text-sm font-semibold">{t(lang, "changeTimeSent")}</p>}
        </>
      )}
    </main>
  );
}
