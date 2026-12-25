import { use, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { dateTimeText, moneyText } from "@/lib/models/format";
import { allowedTransitions } from "@/lib/models/shipment";
import {
  useShipment, useTransitionShipmentMutation, useUpdateShipmentMutation,
} from "@/lib/queries/shipments";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useShipmentScreen(params: Promise<{ id: string }>) {
  const { id } = use(params);
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [qr, setQr] = useState(""); const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const q = useShipment(id, !!user);
  const s = q.data;
  useEffect(() => {
    if (s) QRCode.toDataURL(`${window.location.origin}/track/${s.trackingToken}`, { width: 320, margin: 1 }).then(setQr).catch(() => {});
  }, [s?.trackingToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const transition = useTransitionShipmentMutation(id, {
    onSuccess: () => { qc.invalidateQueries(); setMsg("Saved."); },
    onError: (e: Error) => setMsg(e.message),
  });
  const saveEdit = useUpdateShipmentMutation(id, {
    onSuccess: () => { qc.invalidateQueries(); setMsg("Saved."); },
    onError: (e: Error) => setMsg(e.message),
  });
  const transitions = s ? allowedTransitions(s.status).map((to) => ({
    to, label: STATUS_LABEL[to]?.[lang] ?? to, isCancel: to === "cancelled",
  })) : [];
  const canEdit = !!s && ["created", "assigned"].includes(s.status);
  const trackingHref = s ? `/track/${s.trackingToken}` : "";
  const trackingLabel = s ? `/track/${s.trackingToken.slice(0, 18)}…` : "";
  const codLine = s
    ? moneyText(s.codMinor, s.currency, lang) + (s.collectedMinor !== undefined
        ? ` (${t(lang, "collected")} ${moneyText(s.collectedMinor, s.collectedCurrency ?? s.currency, lang)})` : "")
    : "";
  const onTransition = (to: (typeof transitions)[number]["to"]) => transition.mutate({
    to, failureReason: to === "failed_attempt" ? "no_answer" : undefined,
    proofType: to === "delivered" ? "code" : undefined, proofCode: s?.proofCode,
    collectedMinor: to === "delivered" ? s?.codMinor : undefined,
  });
  const onEditChange = (field: string, value: string) => setEdit({ ...edit, [field]: value });
  const labels = {
    recipient: t(lang, "recipient"),
    city: t(lang, "city"),
    merchant: t(lang, "merchant"),
    collected: t(lang, "collected"),
    fee: t(lang, "fee"),
    drivers: t(lang, "drivers"),
    attempts: t(lang, "attempts"),
    deliveryCode: t(lang, "deliveryCode"),
    landmark: t(lang, "landmark"),
    notes: t(lang, "notes"),
    save: t(lang, "save"),
    history: t(lang, "history"),
    printLabel: t(lang, "printLabel"),
  };
  const statusLabel = (status: string) => STATUS_LABEL[status]?.[lang] ?? status;
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    dateTime: (iso: string) => dateTimeText(iso, lang),
  };
  const onSaveEditClick = () => saveEdit.mutate(edit);
  const onPrintLabel = () => window.print();
  return { q, s, qr, msg, transitions, canEdit, trackingHref, trackingLabel, codLine, onTransition, onEditChange, labels, statusLabel, format, onSaveEditClick, onPrintLabel };
}
