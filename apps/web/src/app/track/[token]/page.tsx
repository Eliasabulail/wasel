"use client";
import { use, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { formatMoney } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { CheckIcon, PhoneIcon } from "@/components/icons";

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
        <p className="flex items-center gap-2">
          <span aria-hidden className="grid h-10 w-10 place-items-center rounded-2xl bg-navy text-base font-black text-lime2">و</span>
          <span className="leading-tight">
            <span className="block font-black tracking-tight">Wasel <span className="text-coral">واصل</span></span>
            {d && <span className="block text-xs text-navy/50">{d.companyName} · {d.city}</span>}
          </span>
        </p>
        <button className="pill !bg-white shadow-card" onClick={() => setLang(lang === "en" ? "ar" : "en")}>{lang === "en" ? "العربية" : "English"}</button>
      </div>
      {q.isLoading && <div className="card">…</div>}
      {q.error && <div className="card text-red-600">{(q.error as Error).message}</div>}
      {d && (
        <>
          <section className="rounded-[2rem] bg-coral p-5 text-navy shadow-card">
            <p className="text-xs font-black uppercase tracking-widest">{d.trackingNumber} · {t(lang, "from")} {d.merchantName}</p>
            <h1 className="mt-1.5 text-[2rem] font-black leading-[1.08] tracking-tight">{headline}</h1>
            <svg viewBox="0 0 320 90" className="mt-3 w-full" style={{ direction: "ltr" }} aria-hidden>
              <path d="M10 70 C 90 20, 170 90, 250 45 S 300 25, 310 30" fill="none" stroke="#141433" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />
              <circle cx="10" cy="70" r="6" fill="#141433" />
              <rect x="228" y="38" width="34" height="26" rx="6" fill="#b8e62e" stroke="#141433" strokeWidth="3" transform="rotate(-8 245 51)" />
              <circle cx="310" cy="30" r="8" fill="#fff" stroke="#141433" strokeWidth="3" />
            </svg>
            <p className="text-sm font-semibold">
              {d.status === "out_for_delivery" && d.driverName
                ? `${lang === "ar" ? "يصل اليوم" : "Arriving today"} · ${d.driverName}`
                : `${d.companyName} · ${d.city}`}
            </p>
          </section>

          <section className="card mt-3">
            <ol>
            {steps.map((s, i) => {
              const done = reached > stepReached[i]! || (i === 3 && d.status === "delivered");
              const active = reached === stepReached[i] || (i === 2 && d.status === "out_for_delivery");
              const ev = d.events.filter((e) => e.to === s.key).pop();
              return (
                <li key={s.key} className="relative flex items-center gap-3 pb-5 last:pb-0">
                  {i < steps.length - 1 && (
                    <span aria-hidden className={`absolute start-[13px] top-8 h-[calc(100%-2rem)] w-0.5 rounded ${done ? "bg-lime2" : "bg-navy/10"}`} />
                  )}
                  <span aria-hidden className={`z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 ${done ? "border-lime2 bg-lime2 text-navy" : active ? "border-coral bg-coral text-white" : "border-navy/20 bg-white text-transparent"}`}>
                    {done ? <CheckIcon className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full bg-current" />}
                  </span>
                  <b className={`flex-1 ${done || active ? "" : "text-navy/40"}`}>{s.label}</b>
                  <span className="text-sm text-navy/50">
                    {ev ? new Date(ev.createdAt).toLocaleString(lang === "ar" ? "ar-PS" : "en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : i === 3 && d.status !== "delivered" ? (lang === "ar" ? "اليوم" : "Today") : ""}
                  </span>
                </li>
              );
            })}
            </ol>
          </section>

          {d.codMinor > 0 && d.status !== "delivered" ? (
            <section className="mt-3 flex items-center justify-between gap-3 rounded-[1.6rem] bg-navy p-5 text-white shadow-card">
              <span>
                <b className="block">{t(lang, "haveReady")}</b>
                <span className="text-sm text-white/60">{t(lang, "cod")}{d.deliveryCode ? ` · ${lang === "ar" ? "الرمز" : "code"} ` : ""}{d.deliveryCode && <span dir="ltr" className="font-bold text-white/85">{d.deliveryCode}</span>}</span>
              </span>
              <b className="whitespace-nowrap text-[1.7rem] font-black text-lime2">{formatMoney(d.codMinor, d.currency, lang)}</b>
            </section>
          ) : d.deliveryCode ? (
            <section className="card mt-3 text-center">
              <p className="text-sm text-navy/60">{t(lang, "deliveryCode")}</p>
              <p className="text-4xl font-black tracking-[.3em]" dir="ltr">{d.deliveryCode}</p>
            </section>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {d.driverPhone
              ? <a className="btn-navy" href={`tel:${d.driverPhone}`}><PhoneIcon className="h-4 w-4" />{t(lang, "call")} {d.driverName}</a>
              : <span className="btn-navy opacity-50"><PhoneIcon className="h-4 w-4" />{t(lang, "call")}</span>}
            <button className="btn-white" onClick={() => change.mutate()}>
              {t(lang, "changeTime")}
            </button>
          </div>
          {sent && <p className="msg-ok mt-3 text-center" role="status">{t(lang, "changeTimeSent")}</p>}
        </>
      )}
    </main>
  );
}
