"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, toMinor, type Shipment } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { isOffline, useUi, type QueuedAction } from "@/stores/ui";
import { Shell, StatusPill } from "@/components/Shell";
import { ArrowIcon, NavIcon, PhoneIcon, ScanIcon } from "@/components/icons";

interface Stops { driver: string; stops: Shipment[]; cashHeld: Record<string, number> }

function RouteMap({ stops, current }: { stops: Shipment[]; current: number }) {
  const pts = stops.slice(0, 6).map((_, i) => [40 + i * 52, 230 - i * 38] as const);
  return (
    <svg viewBox="0 0 360 280" className="h-64 w-full" style={{ direction: "ltr" }} aria-hidden>
      <rect width="360" height="280" fill="#e9e7f5" />
      {[46, 128, 212].map((y) => <line key={y} x1="0" y1={y} x2="360" y2={y - 34} stroke="#ffffff" strokeWidth="14" />)}
      {[70, 180, 292].map((x) => <line key={x} x1={x} y1="0" x2={x - 26} y2="280" stroke="#ffffff" strokeWidth="14" />)}
      {[88, 170, 252].map((y) => <line key={y} x1="0" y1={y} x2="360" y2={y - 20} stroke="#dcd8ef" strokeWidth="5" />)}
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#141433" strokeWidth="3.5" strokeDasharray="0.1 10" strokeLinecap="round" />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === current ? 11 : 6.5}
          fill={i === current ? "#ff6b4a" : i < current ? "#b8e62e" : "#fff"}
          stroke="#141433" strokeWidth={i === current ? 0 : 2.5} />
      ))}
    </svg>
  );
}

function SignaturePad({ onChange }: { onChange: (data: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  function pos(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) * (ref.current!.width / r.width), (e.clientY - r.top) * (ref.current!.height / r.height)] as const;
  }
  return (
    <canvas ref={ref} width={600} height={220} className="w-full touch-none rounded-2xl border-2 border-dashed border-navy/25 bg-white"
      onPointerDown={(e) => { drawing.current = true; const [x, y] = pos(e); const c = ref.current!.getContext("2d")!; c.beginPath(); c.moveTo(x, y); }}
      onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = pos(e); const c = ref.current!.getContext("2d")!; c.lineWidth = 4; c.lineCap = "round"; c.strokeStyle = "#141433"; c.lineTo(x, y); c.stroke(); }}
      onPointerUp={() => { drawing.current = false; onChange(ref.current!.toDataURL()); }} />
  );
}

export default function DriverPage() {
  const { lang, token, user, simulateOffline, setOffline, queue, setQueue } = useUi();
  const qc = useQueryClient();
  const [index, setIndex] = useState(0);
  const [sheet, setSheet] = useState<"none" | "deliver" | "fail" | "scan">("none");
  const [code, setCode] = useState(""); const [signature, setSignature] = useState("");
  const [photoName, setPhotoName] = useState(""); const [collected, setCollected] = useState("");
  const [scanValue, setScanValue] = useState(""); const [msg, setMsg] = useState("");
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const offline = isOffline(simulateOffline) || !online;

  const stops = useQuery({
    queryKey: ["driver-stops", user?.id], enabled: user?.role === "driver",
    queryFn: () => api<Stops>("/v1/driver/stops", token),
  });
  const list = stops.data?.stops ?? [];
  const current = list[Math.min(index, Math.max(0, list.length - 1))];
  const next = list[Math.min(index + 1, Math.max(0, list.length - 1))];

  async function act(action: Omit<QueuedAction, "clientEventId">) {
    const full: QueuedAction = { ...action, clientEventId: crypto.randomUUID() };
    if (offline) {
      setQueue([...queue, full]);
      setMsg(`${t(lang, "offline")} · ${queue.length + 1} ${t(lang, "queued")}`);
      setSheet("none");
      return;
    }
    try {
      await post(`/v1/shipments/${action.shipmentId}/transitions`, token, full);
      qc.invalidateQueries(); setSheet("none"); setMsg("Saved.");
    } catch (e) { setMsg((e as Error).message); }
  }
  const sync = useMutation({
    mutationFn: () => post<{ results: { status: string; error?: string; detail?: string }[] }>("/v1/driver/sync", token, { actions: queue }),
    onSuccess: (r) => {
      setQueue([]);
      qc.invalidateQueries();
      setMsg(r.results.map((x) => x.status + (x.detail ? `: ${x.detail}` : x.error ? `: ${x.error}` : "")).join(" · ") || "Queue empty");
    },
    onError: (e: Error) => setMsg(e.message),
  });

  if (user?.role !== "driver")
    return <Shell><div className="card"><p className="font-bold">Switch to a driver demo role (Yousef / Ahmad / Sami R.) to see today's stops.</p></div></Shell>;

  return (
    <Shell>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span>
          <h1 className="whitespace-nowrap text-xl font-black tracking-tight">{t(lang, "todayStops")}</h1>
          <span className="block text-sm text-navy/50">{stops.data?.driver}{list.length ? ` · ${list.length} ${t(lang, "stops")}` : ""}</span>
        </span>
        <span className="flex-1" />
        <button className="pill" onClick={() => setOffline(!simulateOffline)}>
          {simulateOffline ? t(lang, "goOnline") : t(lang, "goOffline")}
        </button>
        {queue.length > 0 && !offline && <button className="btn-lime !py-2" onClick={() => sync.mutate()}>{t(lang, "syncNow")} ({queue.length})</button>}
      </div>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      {queue.length > 0 && (
        <div className="card mb-3 border-2 border-coral !p-3 text-sm">
          <b>{queue.length} {t(lang, "queued")}:</b> {queue.map((q) => q.label).join(" · ")}
        </div>
      )}

      {current ? (
        <section className="overflow-hidden rounded-[2rem] bg-white shadow-card">
          <div className="relative">
            <RouteMap stops={list} current={Math.min(index, 5)} />
            <p className="absolute start-4 top-4 rounded-full bg-navy px-3.5 py-1.5 text-sm font-black text-white shadow-card">
              {t(lang, "stop")} {Math.min(index + 1, list.length)} {t(lang, "of")} {list.length}
            </p>
            {offline && (
              <span className="absolute end-4 top-4 rounded-full bg-coral px-3.5 py-1.5 text-xs font-black text-white shadow-card">
                {t(lang, "offline")} · {queue.length} {t(lang, "queued")}
              </span>
            )}
          </div>
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black tracking-tight">{current.recipientName}</h2>
                <p className="text-navy/60">{current.area}, {current.landmark} · {current.city}</p>
                <p className="mt-1 flex gap-2 text-sm"><b>{current.trackingNumber}</b><StatusPill status={current.status} /></p>
              </div>
              {current.codMinor > 0 && <p className="whitespace-nowrap text-xl font-black">{formatMoney(current.codMinor, current.currency, lang)}</p>}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <a className="pill text-center" href={`tel:${current.recipientPhone}`}><PhoneIcon className="h-4 w-4" />{t(lang, "call")}</a>
              <a className="pill text-center" target="_blank" rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${current.area} ${current.city} Palestine`)}`}>
                <NavIcon className="h-4 w-4" />{t(lang, "navigate")}
              </a>
              <button className="pill !bg-coral-light font-bold !text-[#9a2f14]" onClick={() => setSheet("fail")}>{t(lang, "failed")}</button>
            </div>

            {current.status === "assigned" && (
              <button className="btn-lime mt-3 w-full" onClick={() => act({ shipmentId: current.id, to: "picked_up", baseVersion: current.version, label: `${current.trackingNumber} picked up` })}>
                {t(lang, "pickedUp")} <ArrowIcon />
              </button>
            )}
            {(current.status === "picked_up" || current.status === "at_hub" || current.status === "failed_attempt") && (
              <button className="btn-lime mt-3 w-full" onClick={() => act({ shipmentId: current.id, to: "out_for_delivery", baseVersion: current.version, label: `${current.trackingNumber} out` })}>
                {t(lang, "onTheWay")} <ArrowIcon />
              </button>
            )}
            {current.status === "out_for_delivery" && (
              <button className="btn-lime mt-3 w-full !py-4 text-lg" onClick={() => { setCollected(String(current.codMinor / 100)); setSheet("deliver"); }}>
                <ScanIcon /> {t(lang, "scanDeliver")} <ArrowIcon />
              </button>
            )}
            <button className="pill mt-3 w-full" onClick={() => setSheet("scan")}><ScanIcon className="h-4 w-4" />Scan / enter tracking code</button>

            {sheet === "scan" && (
              <div className="mt-3 flex gap-2">
                <input className="input" dir="ltr" placeholder="TRK-10481" value={scanValue} onChange={(e) => setScanValue(e.target.value)} />
                <button className="btn-navy" onClick={() => {
                  const i = list.findIndex((s) => s.trackingNumber.toLowerCase() === scanValue.trim().toLowerCase());
                  if (i >= 0) { setIndex(i); setSheet("none"); setMsg(`Stop ${i + 1}: ${list[i]!.recipientName}`); }
                  else setMsg("Tracking code not in today's stops.");
                }}>OK</button>
              </div>
            )}
            {sheet === "fail" && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(["no_answer", "refused", "wrong_address", "postponed", "other"] as const).map((r) => (
                  <button key={r} className="pill !bg-coral-light" onClick={() => act({
                    shipmentId: current.id, to: "failed_attempt", failureReason: r,
                    baseVersion: current.version, label: `${current.trackingNumber} failed (${r})`,
                  })}>{r.replaceAll("_", " ")}</button>
                ))}
              </div>
            )}
            {sheet === "deliver" && (
              <div className="mt-4 space-y-3 rounded-3xl bg-lav p-4">
                <h3 className="font-black">{t(lang, "proof")}</h3>
                <div>
                  <span className="label">{t(lang, "enterCode")}</span>
                  <input className="input" dir="ltr" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="4815" />
                </div>
                <div><span className="label">{t(lang, "signature")}</span><SignaturePad onChange={setSignature} /></div>
                <div>
                  <span className="label">{t(lang, "photo")}</span>
                  <input className="input" type="file" accept="image/*" onChange={(e) => setPhotoName(e.target.files?.[0]?.name ?? "")} />
                </div>
                {current.codMinor > 0 && (
                  <div>
                    <span className="label">{t(lang, "collected")} ({current.currency})</span>
                    <input className="input" dir="ltr" inputMode="decimal" value={collected} onChange={(e) => setCollected(e.target.value)} />
                  </div>
                )}
                <button className="btn-lime w-full" onClick={() => act({
                  shipmentId: current.id, to: "delivered", baseVersion: current.version,
                  label: `${current.trackingNumber} delivered`,
                  proofType: code ? "code" : signature ? "signature" : "photo",
                  proofCode: code || undefined, signatureData: signature || undefined,
                  photoName: photoName || undefined,
                  collectedMinor: current.codMinor > 0 ? toMinor(Number(collected || 0), current.currency) : undefined,
                })}>{t(lang, "confirmDelivery")}</button>
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-navy/10 pt-3 text-sm">
              <button className="pill !min-h-[44px] disabled:opacity-30" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowIcon className="h-3.5 w-3.5 rotate-180 rtl:rotate-0" />Prev</button>
              <span className="text-navy/60">{next && next.id !== current.id ? `${t(lang, "next")}: ${next.recipientName}, ${next.city}` : ""}</span>
              <button className="pill !min-h-[44px] disabled:opacity-30" disabled={index >= list.length - 1} onClick={() => setIndex(index + 1)}>Next<ArrowIcon className="h-3.5 w-3.5" /></button>
            </div>
            <p className="mt-2 text-end text-sm font-bold">
              {t(lang, "cashHeld")} {Object.entries(stops.data?.cashHeld ?? {}).map(([c, v]) => formatMoney(v, c as never, lang)).join(" · ") || "₪ 0"}
            </p>
          </div>
        </section>
      ) : <div className="card">{t(lang, "noData")}</div>}

      <div className="mt-4 space-y-2">
        {list.map((s, i) => (
          <button key={s.id} onClick={() => setIndex(i)} className={`card flex w-full items-center gap-3 text-start !p-3 ${i === index ? "border-2 border-lime2" : ""}`}>
            <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-black ${i === index ? "bg-lime2 text-navy" : "bg-lav text-navy/60"}`}>{i + 1}</span>
            <span className="flex-1"><b>{s.recipientName}</b><span className="block text-sm text-navy/50">{s.trackingNumber} · {s.city}</span></span>
            <StatusPill status={s.status} />
          </button>
        ))}
      </div>
    </Shell>
  );
}
