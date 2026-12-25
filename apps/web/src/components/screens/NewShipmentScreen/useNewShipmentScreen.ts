import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Currency } from "@wasel/shared";
import { useMerchantOptions } from "@/lib/queries/companies";
import { useCreateShipmentMutation } from "@/lib/queries/shipments";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { CITIES, CURRENCIES, SERVICE_TYPES } from "./NewShipmentScreen.constants";

export function useNewShipmentScreen() {
  const { lang, user } = useUi();
  const router = useRouter(); const qc = useQueryClient();
  const [f, setF] = useState({ recipientName: "", recipientPhone: "", city: "Ramallah", area: "", landmark: "", notes: "", weightKg: "1", cod: "", currency: "ILS" as Currency, serviceType: "standard", merchantId: "", externalOrderId: "" });
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const merchants = useMerchantOptions(!!user && user.role !== "merchant");
  const create = useCreateShipmentMutation({
    onSuccess: (s) => { qc.invalidateQueries(); router.push(`/shipments/${s.id}`); },
  });
  const cities = CITIES;
  const currencies = CURRENCIES;
  const serviceTypes = SERVICE_TYPES;
  const labels = {
    createShipment: t(lang, "createShipment"),
    merchant: t(lang, "merchant"),
    noMerchantYet: t(lang, "noMerchantYet"),
    recipient: t(lang, "recipient"),
    phone: t(lang, "phone"),
    city: t(lang, "city"),
    area: t(lang, "area"),
    landmark: t(lang, "landmark"),
    notes: t(lang, "notes"),
    weight: t(lang, "weight"),
    service: t(lang, "service"),
    codAmount: t(lang, "codAmount"),
    currency: t(lang, "currency"),
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); create.mutate(f); };
  const onMerchantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => set("merchantId", e.target.value);
  const onExternalOrderIdChange = (e: React.ChangeEvent<HTMLInputElement>) => set("externalOrderId", e.target.value);
  const onRecipientNameChange = (e: React.ChangeEvent<HTMLInputElement>) => set("recipientName", e.target.value);
  const onRecipientPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => set("recipientPhone", e.target.value);
  const onCityChange = (e: React.ChangeEvent<HTMLSelectElement>) => set("city", e.target.value);
  const onAreaChange = (e: React.ChangeEvent<HTMLInputElement>) => set("area", e.target.value);
  const onLandmarkChange = (e: React.ChangeEvent<HTMLInputElement>) => set("landmark", e.target.value);
  const onNotesChange = (e: React.ChangeEvent<HTMLInputElement>) => set("notes", e.target.value);
  const onWeightKgChange = (e: React.ChangeEvent<HTMLInputElement>) => set("weightKg", e.target.value);
  const onServiceTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => set("serviceType", e.target.value);
  const onCodChange = (e: React.ChangeEvent<HTMLInputElement>) => set("cod", e.target.value);
  const onCurrencyChange = (e: React.ChangeEvent<HTMLSelectElement>) => set("currency", e.target.value);
  return { user, f, merchants, create, cities, currencies, serviceTypes, labels, onSubmit, onMerchantIdChange, onExternalOrderIdChange, onRecipientNameChange, onRecipientPhoneChange, onCityChange, onAreaChange, onLandmarkChange, onNotesChange, onWeightKgChange, onServiceTypeChange, onCodChange, onCurrencyChange };
}
