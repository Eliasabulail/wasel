"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashHeldText, minorInputText, moneyText, plainDateText } from "@/lib/models/format";
import {
  useApproveHandoverMutation, useCreateHandoverMutation,
  useCreateSettlementMutation, useHandovers, useSettlements,
} from "@/lib/queries/cash";
import { useMerchantOptions } from "@/lib/queries/companies";
import { useDrivers } from "@/lib/queries/drivers";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell } from "@/components/Shell";
import { CashIcon } from "@/components/icons";

export default function CashPage() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [received, setReceived] = useState<Record<string, string>>({});
  const [merchantId, setMerchantId] = useState("");
  const [msg, setMsg] = useState("");
  const handovers = useHandovers(!!user);
  const settlements = useSettlements(!!user);
  const canDrivers = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const drivers = useDrivers(canDrivers);
  const merchants = useMerchantOptions(!!user);
  const done = (m: string) => { qc.invalidateQueries(); setMsg(m); };
  const approve = useApproveHandoverMutation({
    onSuccess: () => done("Handover approved."), onError: (e: Error) => setMsg(e.message),
  });
  const createHandover = useCreateHandoverMutation({
    onSuccess: () => done("Handover created from unhanded collections."), onError: (e: Error) => setMsg(e.message),
  });
  const settle = useCreateSettlementMutation({
    onSuccess: (s) => done(`Settlement for ${s.merchantName}: net ${moneyText(s.netMinor, s.currency, lang)}`),
    onError: (e: Error) => setMsg(e.message),
  });
  const canApprove = user && ["accountant", "company_owner", "platform_admin"].includes(user.role);

  return (
    <Shell>
      <h1 className="page-title flex items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-lime2"><CashIcon /></span>{t(lang, "cash")}</h1>
      {msg && <p className="msg-ok" role="status">{msg}</p>}
      <h2 className="section-title !mt-2">{t(lang, "handovers")}</h2>
      <div className="space-y-2">
        {(handovers.data ?? []).map((h) => (
          <div key={h.id} className="card">
            <div className="flex flex-wrap items-center gap-2">
              <b className="flex-1">{h.driverName} · {h.date}</b>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${h.status === "approved" ? "bg-lime2/40" : h.status === "pending" ? "bg-amber-100" : "bg-red-100"}`}>{h.status}</span>
            </div>
            <p className="mt-1 text-sm text-navy/70">
              {t(lang, "expected")}: <b>{moneyText(h.expectedMinor, h.currency, lang)}</b>
              {h.receivedMinor !== undefined && <> · {t(lang, "received")}: <b>{moneyText(h.receivedMinor, h.currency, lang)}</b>
                · diff <b className={h.differenceMinor ? "text-coral" : ""}>{moneyText(h.differenceMinor ?? 0, h.currency, lang)}</b>
                {h.approverName ? ` · ${h.approverName}` : ""}</>}
            </p>
            {h.status === "pending" && canApprove && (
              <div className="mt-2 flex gap-2">
                <input className="input" dir="ltr" inputMode="decimal" placeholder={minorInputText(h.expectedMinor, h.currency)}
                  value={received[h.id] ?? ""} onChange={(e) => setReceived({ ...received, [h.id]: e.target.value })} />
                <button className="btn-lime shrink-0" onClick={() => approve.mutate({ handover: h, receivedText: received[h.id] })}>{t(lang, "approve")}</button>
              </div>
            )}
          </div>
        ))}
        {handovers.data?.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
      </div>

      <h2 className="section-title">{t(lang, "drivers")} · {t(lang, "cashHeld")}</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {(drivers.data ?? []).map((d) => (
          <div key={d.id} className="card">
            <p className="flex items-center gap-2.5">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy font-black text-lime2">{d.name.charAt(0)}</span>
              <b>{d.name}</b>
            </p>
            <p className="mt-2 text-lg font-black">{cashHeldText(d.cashHeld, lang)}</p>
            <button className="pill mt-2" onClick={() => createHandover.mutate(d.id)}>End-of-day handover</button>
          </div>
        ))}
      </div>

      <h2 className="section-title">{t(lang, "settlements")} (COD − {t(lang, "fee")})</h2>
      {canApprove && (
        <div className="card mb-3 flex flex-wrap gap-2">
          <select className="input !w-auto flex-1" value={merchantId} onChange={(e) => setMerchantId(e.target.value)}>
            <option value="">{t(lang, "merchant")}…</option>
            {(merchants.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <button className="btn-navy" disabled={!merchantId} onClick={() => settle.mutate(merchantId)}>{t(lang, "generate")} ILS</button>
        </div>
      )}
      <div className="space-y-2">
        {(settlements.data ?? []).map((s) => (
          <div key={s.id} className="card">
            <b>{s.merchantName}</b> · {plainDateText(s.createdAt)} · {s.shipmentIds.length} shipments · {s.status}
            <p className="mt-1 text-sm">COD {moneyText(s.codMinor, s.currency, lang)} − {t(lang, "fee")} {moneyText(s.feesMinor, s.currency, lang)}
              = <b className="text-lg">{moneyText(s.netMinor, s.currency, lang)}</b></p>
          </div>
        ))}
        {settlements.data?.length === 0 && <p className="card text-navy/50">{t(lang, "noData")}</p>}
      </div>
    </Shell>
  );
}
