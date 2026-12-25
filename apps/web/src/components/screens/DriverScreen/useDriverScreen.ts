import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { transitionShipment } from "@/lib/adapters/shipments.adapter";
import { cashHeldText, minorInputText, moneyText, parseMajorToMinor } from "@/lib/models/format";
import { useDriverStops, useSyncDriverQueueMutation } from "@/lib/queries/drivers";
import { t } from "@/lib/i18n";
import { isOffline, useUi, type QueuedAction } from "@/stores/ui";
import { FAIL_REASONS } from "./DriverScreen.constants";

export function useDriverScreen() {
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

  const stops = useDriverStops(user?.role === "driver");
  const list = stops.data?.stops ?? [];
  const current = list[Math.min(index, Math.max(0, list.length - 1))];
  const next = list[Math.min(index + 1, Math.max(0, list.length - 1))];

  async function act(action: Omit<QueuedAction, "clientEventId">) {
    const full: QueuedAction = { ...action, clientEventId: crypto.randomUUID() };
    if (offline) {
      // Read the live queue, not the render closure, so rapid actions
      // cannot overwrite each other.
      setQueue([...useUi.getState().queue, full]);
      setMsg(`${t(lang, "offline")} · ${queue.length + 1} ${t(lang, "queued")}`);
      setSheet("none");
      return;
    }
    try {
      await transitionShipment(token, action.shipmentId, full);
      qc.invalidateQueries(); setSheet("none"); setMsg("Saved.");
    } catch (e) { setMsg((e as Error).message); }
  }
  const sync = useSyncDriverQueueMutation({
    onSuccess: (r) => {
      setQueue([]);
      qc.invalidateQueries();
      setMsg(r.results.map((x) => x.status + (x.detail ? `: ${x.detail}` : x.error ? `: ${x.error}` : "")).join(" · ") || "Queue empty");
    },
    onError: (e: Error) => setMsg(e.message),
  });

  const showDriverGate = user?.role !== "driver";
  const stopsSubtitle = `${stops.data?.driver ?? ""}${list.length ? ` · ${list.length} ${t(lang, "stops")}` : ""}`;
  const queueLabels = queue.map((q) => q.label).join(" · ");
  const routeCurrent = Math.min(index, 5);
  const stopPosition = Math.min(index + 1, list.length);
  const callHref = current ? `tel:${current.recipientPhone}` : "";
  const navigateHref = current
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${current.area} ${current.city} Palestine`)}`
    : "";
  const nextStopText = next && current && next.id !== current.id ? `${t(lang, "next")}: ${next.recipientName}, ${next.city}` : "";
  const failReasonOptions = FAIL_REASONS.map((value) => ({ value, label: value.replaceAll("_", " ") }));
  const onScanSubmit = () => {
    const i = list.findIndex((s) => s.trackingNumber.toLowerCase() === scanValue.trim().toLowerCase());
    if (i >= 0) { setIndex(i); setSheet("none"); setMsg(`Stop ${i + 1}: ${list[i]!.recipientName}`); }
    else setMsg("Tracking code not in today's stops.");
  };
  const onFailReason = (reason: (typeof FAIL_REASONS)[number]) => current && act({
    shipmentId: current.id, to: "failed_attempt", failureReason: reason,
    baseVersion: current.version, label: `${current.trackingNumber} failed (${reason})`,
  });
  const onSelectStop = (i: number) => setIndex(i);
  const onSignatureChange = setSignature;
  const labels = {
    todayStops: t(lang, "todayStops"),
    stops: t(lang, "stops"),
    goOnline: t(lang, "goOnline"),
    goOffline: t(lang, "goOffline"),
    syncNow: t(lang, "syncNow"),
    queued: t(lang, "queued"),
    stop: t(lang, "stop"),
    of: t(lang, "of"),
    offline: t(lang, "offline"),
    call: t(lang, "call"),
    navigate: t(lang, "navigate"),
    failed: t(lang, "failed"),
    pickedUp: t(lang, "pickedUp"),
    onTheWay: t(lang, "onTheWay"),
    scanDeliver: t(lang, "scanDeliver"),
    proof: t(lang, "proof"),
    enterCode: t(lang, "enterCode"),
    signature: t(lang, "signature"),
    photo: t(lang, "photo"),
    collected: t(lang, "collected"),
    confirmDelivery: t(lang, "confirmDelivery"),
    next: t(lang, "next"),
    cashHeld: t(lang, "cashHeld"),
    noData: t(lang, "noData"),
    driverOnly: t(lang, "driverOnly"),
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
    minorInput: (minor: Parameters<typeof minorInputText>[0], currency: Parameters<typeof minorInputText>[1]) => minorInputText(minor, currency),
  };
  const onOfflineClick = () => setOffline(!simulateOffline);
  const onSyncClick = () => sync.mutate(queue);
  const onOpenFail = () => setSheet("fail");
  const onPickedUp = () => { if (!current) return; act({ shipmentId: current.id, to: "picked_up", baseVersion: current.version, label: `${current.trackingNumber} picked up` }); };
  const onOutForDelivery = () => { if (!current) return; act({ shipmentId: current.id, to: "out_for_delivery", baseVersion: current.version, label: `${current.trackingNumber} out` }); };
  const onOpenDeliver = () => { if (!current) return; setCollected(format.minorInput(current.codMinor, current.currency)); setSheet("deliver"); };
  const onOpenScan = () => setSheet("scan");
  const onScanValueChange = (e: React.ChangeEvent<HTMLInputElement>) => setScanValue(e.target.value);
  const onCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value);
  const onPhotoNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setPhotoName(e.target.files?.[0]?.name ?? "");
  const onCollectedChange = (e: React.ChangeEvent<HTMLInputElement>) => setCollected(e.target.value);
  const onConfirmDelivery = () => { if (!current) return; act({
                    shipmentId: current.id, to: "delivered", baseVersion: current.version,
                    label: `${current.trackingNumber} delivered`,
                    proofType: code ? "code" : signature ? "signature" : "photo",
                    proofCode: code || undefined, signatureData: signature || undefined,
                    photoName: photoName || undefined,
                    collectedMinor: current.codMinor > 0 ? parseMajorToMinor(collected, current.currency) : undefined,
                  }); };
  const onPrevStop = () => setIndex(index - 1);
  const onNextStop = () => setIndex(index + 1);
  return { showDriverGate, list, current, index, sheet, code, collected, scanValue, msg, queue, offline, simulateOffline, stops, stopsSubtitle, queueLabels, routeCurrent, stopPosition, callHref, navigateHref, nextStopText, failReasonOptions, onScanSubmit, onFailReason, onSelectStop, onSignatureChange, labels, format, onOfflineClick, onSyncClick, onOpenFail, onPickedUp, onOutForDelivery, onOpenDeliver, onOpenScan, onScanValueChange, onCodeChange, onPhotoNameChange, onCollectedChange, onConfirmDelivery, onPrevStop, onNextStop };
}
