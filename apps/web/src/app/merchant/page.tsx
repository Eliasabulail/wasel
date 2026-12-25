"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatMoney, type Currency, type Shipment } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell, StatusPill } from "@/components/Shell";
import { StoreIcon } from "@/components/icons";

interface Settlement { id: string; merchantName: string; currency: Currency; codMinor: number; feesMinor: number; netMinor: number; status: string; createdAt: string }

export default function MerchantPage() {
  const { lang, token, user } = useUi();
  const qc = useQueryClient();
  const [newKey, setNewKey] = useState(""); const [webhookUrl, setWebhookUrl] = useState("");
  const [msg, setMsg] = useState("");
  const shipments = useQuery({ queryKey: ["merchant-shipments", user?.id], enabled: !!user, queryFn: () => api<{ items: Shipment[] }>("/v1/shipments?limit=30", token) });
  const settlements = useQuery({ queryKey: ["settlements", user?.id], enabled: !!user, queryFn: () => api<Settlement[]>("/v1/settlements", token) });
  const keys = useQuery({ queryKey: ["api-keys", user?.id], enabled: !!user, queryFn: () => api<{ id: string; label: string; prefix: string; revoked: boolean }[]>("/v1/merchant/api-keys", token) });
  const hooks = useQuery({ queryKey: ["webhooks", user?.id], enabled: !!user, queryFn: () => api<{ webhooks: { url: string; active: boolean }[]; deliveries: { id: string; url: string; event: string; status: string; httpStatus?: number; error?: string }[] }>("/v1/merchant/webhooks", token) });
  const createKey = useMutation({
    mutationFn: () => post<{ apiKey: string; note: string }>("/v1/merchant/api-keys", token, { label: "Store integration" }),
    onSuccess: (r) => { setNewKey(r.apiKey); qc.invalidateQueries(); }, onError: (e: Error) => setMsg(e.message),
  });
  const saveHook = useMutation({
    mutationFn: () => post<{ url: string; secret: string }>("/v1/merchant/webhooks", token, { url: webhookUrl }),
    onSuccess: (r) => { setMsg(`Webhook saved. Signing secret: ${r.secret}`); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });

  return (
    <Shell>
      <div className="mb-3 flex items-center gap-2">
        <h1 className="page-title !mb-0 flex flex-1 items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-navy text-lime2"><StoreIcon /></span>{t(lang, "merchant")}{user?.role === "merchant" ? ` · ${user.name}` : ""}</h1>
        <Link href="/shipments/new" className="btn-coral !py-2">{t(lang, "newShipment")}</Link>
      </div>
      {user?.role !== "merchant" && <p className="card mb-3 text-sm">{t(lang, "merchantStaffNote")}</p>}
      {msg && <p className="msg-ok break-all" role="status">{msg}</p>}

      <div className="space-y-2">
        {shipments.data?.items.length === 0 && <p className="card text-navy/50">{t(lang, "noShipmentsYet")}</p>}
        {(shipments.data?.items ?? []).map((s) => (
          <Link key={s.id} href={`/shipments/${s.id}`} className="card flex items-center gap-3 !p-3">
            <span className="flex-1"><b>{s.trackingNumber}</b> <StatusPill status={s.status} />
              <span className="block text-sm text-navy/60">{s.recipientName} · {s.city} · {s.merchantName}</span></span>
            <b>{s.codMinor > 0 ? formatMoney(s.codMinor, s.currency, lang) : "—"}</b>
          </Link>
        ))}
      </div>

      <h2 className="section-title">{t(lang, "settlements")} / payouts</h2>
      <div className="space-y-2">
        {(settlements.data ?? []).map((s) => (
          <div key={s.id} className="card"><b>{s.merchantName}</b> · {s.status} · net <b>{formatMoney(s.netMinor, s.currency, lang)}</b>
            <span className="block text-sm text-navy/60">COD {formatMoney(s.codMinor, s.currency, lang)} − fees {formatMoney(s.feesMinor, s.currency, lang)}</span></div>
        ))}
        {settlements.data?.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
      </div>

      <h2 className="section-title">{t(lang, "apiKeys")}</h2>
      <div className="card">
        <p className="text-sm text-navy/60">Create shipments from your store: <code dir="ltr">POST /v1/shipments</code> with header <code dir="ltr">x-api-key</code> and an idempotency key (your order ID).</p>
        {(keys.data ?? []).map((k) => <p key={k.id} className="mt-2 text-sm" dir="ltr">{k.label} · {k.prefix}… {k.revoked ? "(revoked)" : ""}</p>)}
        {newKey && <p className="mt-2 break-all rounded-2xl bg-navy px-4 py-3 font-mono text-sm text-lime2" dir="ltr">{newKey}<span className="block font-sans text-white/60">Shown once — only a hash is stored.</span></p>}
        <button className="btn-navy mt-3" onClick={() => createKey.mutate()}>Create API key</button>
      </div>

      <h2 className="section-title">{t(lang, "webhooks")}</h2>
      <div className="card">
        <p className="text-sm text-navy/60">Signed status webhooks (<code dir="ltr">x-wasel-signature: sha256=…</code>) update the order in your store.</p>
        {(hooks.data?.webhooks ?? []).map((w, i) => <p key={i} className="mt-1 break-all text-sm" dir="ltr">{w.url} {w.active ? "· active" : ""}</p>)}
        <div className="mt-2 flex gap-2">
          <input className="input" dir="ltr" placeholder="https://your-store.example/webhooks/wasel" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} />
          <button className="btn-navy shrink-0" onClick={() => saveHook.mutate()}>{t(lang, "save")}</button>
        </div>
        <h3 className="mb-1 mt-4 font-bold">Delivery log</h3>
        {(hooks.data?.deliveries ?? []).map((d) => (
          <p key={d.id} className="border-b border-navy/5 py-1 text-sm">
            <b className={d.status === "delivered" ? "text-green-700" : "text-coral"}>{d.status}</b> {d.event}
            <span className="block break-all text-navy/50" dir="ltr">{d.url} {d.httpStatus ? `· HTTP ${d.httpStatus}` : ""} {d.error ?? ""}</span>
          </p>
        ))}
        {hooks.data?.deliveries.length === 0 && <p className="text-sm text-navy/50">{t(lang, "noData")}</p>}
      </div>
    </Shell>
  );
}
