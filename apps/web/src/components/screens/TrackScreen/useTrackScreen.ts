import { use, useState } from "react";
import { moneyText, trackTimeText } from "@/lib/models/format";
import { useChangeDeliveryTimeMutation, useTrack } from "@/lib/queries/tracking";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { STATUS_ORDER, STEP_REACHED } from "./TrackScreen.constants";

export function useTrackScreen(params: Promise<{ token: string }>) {
  const { token } = use(params);
  const { lang, setLang } = useUi();
  const [sent, setSent] = useState(false);
  const q = useTrack(token);
  const change = useChangeDeliveryTimeMutation(token, {
    onSuccess: () => setSent(true),
  });
  const d = q.data;
  const steps = [
    { key: "created", label: t(lang, "orderPlaced") },
    { key: "picked_up", label: t(lang, "pickedUp") },
    { key: "out_for_delivery", label: t(lang, "onTheWay") },
    { key: "delivered", label: t(lang, "atYourDoor") },
  ];
  const order = STATUS_ORDER;
  const reached = d ? order.indexOf(d.status) : -1;
  const stepReached = STEP_REACHED;
  const headline = d?.status === "delivered" ? (lang === "ar" ? "تم التسليم" : "Delivered")
    : d?.status === "out_for_delivery" ? t(lang, "almostDoor")
    : d?.status === "failed_attempt" ? (lang === "ar" ? "سنحاول مرة أخرى" : "We will try again")
    : t(lang, "onTheWay");
  const stepRows = steps.map((s, i) => {
    const done = reached > stepReached[i]! || (i === 3 && d?.status === "delivered");
    const active = reached === stepReached[i] || (i === 2 && d?.status === "out_for_delivery");
    const ev = d?.events.filter((e) => e.to === s.key).pop();
    return {
      key: s.key, label: s.label, done, active, isLast: i === steps.length - 1,
      timeText: ev ? trackTimeText(ev.createdAt, lang) : i === 3 && d?.status !== "delivered" ? (lang === "ar" ? "اليوم" : "Today") : "",
    };
  });
  const arrivalLine = d
    ? d.status === "out_for_delivery" && d.driverName
      ? `${lang === "ar" ? "يصل اليوم" : "Arriving today"} · ${d.driverName}`
      : `${d.companyName} · ${d.city}`
    : "";
  const callHref = d?.driverPhone ? `tel:${d.driverPhone}` : "";
  const codeSuffix = d?.deliveryCode ? ` · ${lang === "ar" ? "الرمز" : "code"} ` : "";
  const showCodCard = !!d && d.codMinor > 0 && d.status !== "delivered";
  const showCodeCard = !!d && !showCodCard && !!d.deliveryCode;
  const labels = {
    from: t(lang, "from"),
    haveReady: t(lang, "haveReady"),
    cod: t(lang, "cod"),
    deliveryCode: t(lang, "deliveryCode"),
    call: t(lang, "call"),
    changeTime: t(lang, "changeTime"),
    changeTimeSent: t(lang, "changeTimeSent"),
    languageToggleLabel: lang === "en" ? "العربية" : "English",
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    trackTime: (iso: string) => trackTimeText(iso, lang),
  };
  const onLangClick = () => setLang(lang === "en" ? "ar" : "en");
  const onChangeClick = () => change.mutate();
  return { q, d, sent, headline, stepRows, arrivalLine, callHref, codeSuffix, showCodCard, showCodeCard, labels, format, onLangClick, onChangeClick };
}
