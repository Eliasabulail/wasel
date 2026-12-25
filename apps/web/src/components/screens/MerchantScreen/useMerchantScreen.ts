import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CREATE_SHIPMENT_ENDPOINT_LABEL } from "@/lib/adapters/merchant.adapter";
import { codText, moneyText } from "@/lib/models/format";
import { useSettlements } from "@/lib/queries/cash";
import {
  useApiKeys, useCreateApiKeyMutation, useSaveWebhookMutation, useWebhooks,
} from "@/lib/queries/merchant";
import { useMerchantShipments } from "@/lib/queries/shipments";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useMerchantScreen() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [newKey, setNewKey] = useState(""); const [webhookUrl, setWebhookUrl] = useState("");
  const [msg, setMsg] = useState("");
  const shipments = useMerchantShipments(!!user);
  const settlements = useSettlements(!!user);
  const keys = useApiKeys(!!user);
  const hooks = useWebhooks(!!user);
  const createKey = useCreateApiKeyMutation({
    onSuccess: (r) => { setNewKey(r.apiKey); qc.invalidateQueries(); }, onError: (e: Error) => setMsg(e.message),
  });
  const saveHook = useSaveWebhookMutation({
    onSuccess: (r) => { setMsg(`Webhook saved. Signing secret: ${r.secret}`); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });
  const endpointLabel = CREATE_SHIPMENT_ENDPOINT_LABEL;
  const titleSuffix = user?.role === "merchant" ? ` · ${user.name}` : "";
  const labels = {
    merchant: t(lang, "merchant"),
    newShipment: t(lang, "newShipment"),
    merchantStaffNote: t(lang, "merchantStaffNote"),
    noShipmentsYet: t(lang, "noShipmentsYet"),
    settlements: t(lang, "settlements"),
    noData: t(lang, "noData"),
    apiKeys: t(lang, "apiKeys"),
    webhooks: t(lang, "webhooks"),
    save: t(lang, "save"),
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cod: (minor: Parameters<typeof codText>[0], currency: Parameters<typeof codText>[1]) => codText(minor, currency, lang),
  };
  const onCreateKeyClick = () => createKey.mutate();
  const onWebhookUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => setWebhookUrl(e.target.value);
  const onSaveHookClick = () => saveHook.mutate(webhookUrl);
  return { user, shipments, settlements, keys, hooks, newKey, webhookUrl, msg, endpointLabel, titleSuffix, labels, format, onCreateKeyClick, onWebhookUrlChange, onSaveHookClick };
}
