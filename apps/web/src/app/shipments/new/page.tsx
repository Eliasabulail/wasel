"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toMinor, type Currency, type Shipment } from "@wasel/shared";
import { api, post } from "@/lib/api";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { Shell } from "@/components/Shell";
import { PackageIcon } from "@/components/icons";

export default function NewShipmentPage() {
  const { lang, token, user } = useUi();
  const router = useRouter(); const qc = useQueryClient();
  const [f, setF] = useState({ recipientName: "", recipientPhone: "", city: "Ramallah", area: "", landmark: "", notes: "", weightKg: "1", cod: "", currency: "ILS" as Currency, serviceType: "standard", merchantId: "", externalOrderId: "" });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const merchants = useQuery({
    queryKey: ["merchants", user?.id], enabled: !!user && user.role !== "merchant",
    queryFn: () => api<{ id: string; name: string }[]>("/v1/merchants", token),
  });
  const create = useMutation({
    mutationFn: () => post<Shipment>("/v1/shipments", token, {
      ...f, zone: f.city, weightKg: Number(f.weightKg), codMinor: toMinor(Number(f.cod || 0), f.currency),
      idempotencyKey: crypto.randomUUID(),
    }),
    onSuccess: (s) => { qc.invalidateQueries(); router.push(`/shipments/${s.id}`); },
  });
  return (
    <Shell>
      <h1 className="page-title flex items-center gap-2.5"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-coral text-white"><PackageIcon /></span>{t(lang, "createShipment")}</h1>
      <form className="card grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        {user?.role !== "merchant" && (
          <label><span className="label">{t(lang, "merchant")}</span>
            <select className="input" value={f.merchantId} onChange={(e) => set("merchantId", e.target.value)}>
              <option value="">{t(lang, "merchant")}…</option>
              {(merchants.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {merchants.data?.length === 0 && (
              <span className="mt-1 block text-sm font-semibold text-coral">{t(lang, "noMerchantYet")}</span>
            )}</label>
        )}
        <label><span className="label">External order ID</span>
          <input className="input" dir="ltr" value={f.externalOrderId} onChange={(e) => set("externalOrderId", e.target.value)} placeholder="ORDER-1234" /></label>
        <label><span className="label">{t(lang, "recipient")} *</span>
          <input className="input" required value={f.recipientName} onChange={(e) => set("recipientName", e.target.value)} /></label>
        <label><span className="label">{t(lang, "phone")} *</span>
          <input className="input" dir="ltr" required value={f.recipientPhone} onChange={(e) => set("recipientPhone", e.target.value)} placeholder="+97059…" /></label>
        <label><span className="label">{t(lang, "city")} *</span>
          <select className="input" value={f.city} onChange={(e) => set("city", e.target.value)}>
            {["Ramallah", "Al-Tira", "Bethlehem", "Hebron", "Nablus", "Jerusalem area"].map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <label><span className="label">{t(lang, "area")}</span>
          <input className="input" value={f.area} onChange={(e) => set("area", e.target.value)} /></label>
        <label><span className="label">{t(lang, "landmark")}</span>
          <input className="input" value={f.landmark} onChange={(e) => set("landmark", e.target.value)} /></label>
        <label><span className="label">{t(lang, "notes")}</span>
          <input className="input" value={f.notes} onChange={(e) => set("notes", e.target.value)} /></label>
        <label><span className="label">{t(lang, "weight")}</span>
          <input className="input" dir="ltr" type="number" step="0.1" min="0.1" value={f.weightKg} onChange={(e) => set("weightKg", e.target.value)} /></label>
        <label><span className="label">{t(lang, "service")}</span>
          <select className="input" value={f.serviceType} onChange={(e) => set("serviceType", e.target.value)}>
            <option value="standard">Standard</option><option value="express">Express</option><option value="same_day">Same day</option>
          </select></label>
        <label><span className="label">{t(lang, "codAmount")}</span>
          <input className="input" dir="ltr" type="number" step="0.001" min="0" value={f.cod} onChange={(e) => set("cod", e.target.value)} /></label>
        <label><span className="label">{t(lang, "currency")}</span>
          <select className="input" value={f.currency} onChange={(e) => set("currency", e.target.value)}>
            <option>ILS</option><option>JOD</option><option>USD</option>
          </select></label>
        {create.error && <p className="text-red-600 sm:col-span-2">{(create.error as Error).message}</p>}
        <button className="btn-coral w-full text-base sm:col-span-2" disabled={create.isPending}>{t(lang, "createShipment")}</button>
      </form>
    </Shell>
  );
}
