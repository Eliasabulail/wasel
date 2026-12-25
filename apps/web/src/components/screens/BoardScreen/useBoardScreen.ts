import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashHeldText, codText, moneyText, weekdayText } from "@/lib/models/format";
import {
  useAssignShipmentsMutation, useBoard, useImportShipmentsMutation, useShipments,
} from "@/lib/queries/shipments";
import { useDrivers } from "@/lib/queries/drivers";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { ZONES } from "./BoardScreen.constants";

export function useBoardScreen() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [status, setStatus] = useState(""); const [zone, setZone] = useState("");
  const [driverId, setDriverId] = useState(""); const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]); const [assignTo, setAssignTo] = useState("");
  const [csv, setCsv] = useState(""); const [msg, setMsg] = useState("");
  const canBoard = user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);

  const board = useBoard(!!canBoard);
  const drivers = useDrivers(!!canBoard);
  const shipments = useShipments({ status, zone, driverId, search }, !!user);
  const assign = useAssignShipmentsMutation({
    onSuccess: () => { setSelected([]); qc.invalidateQueries(); setMsg("Assigned."); },
    onError: (e: Error) => setMsg(e.message),
  });
  const importCsv = useImportShipmentsMutation({
    onSuccess: (r) => { qc.invalidateQueries(); setMsg(`Created ${r.created.join(", ") || "none"}. ${r.errors.join(" ")}`); },
    onError: (e: Error) => setMsg(e.message),
  });

  const b = board.data;
  const totalBar = Math.max(1, (b?.delivered ?? 0) + (b?.onRoad ?? 0) + (b?.waiting ?? 0));
  const pct = Math.round(((b?.delivered ?? 0) / totalBar) * 100);
  const today = weekdayText(lang);
  const needsYou = (b?.needsYou ?? []).map((n) => ({
    ...n,
    href: n.kind === "handover" ? "/cash" : n.shipmentId ? `/shipments/${n.shipmentId}` : "#shipments",
    actionLabel: n.kind === "handover" ? t(lang, "approve") : n.kind === "unassigned" ? t(lang, "assign") : n.kind === "failed" ? t(lang, "retry") : n.action,
  }));
  const statusOptions = Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label: label[lang] }));
  const activeDrivers = (drivers.data ?? []).filter((d) => d.active !== false);
  const barWidths = {
    delivered: ((b?.delivered ?? 0) / totalBar) * 100,
    onRoad: ((b?.onRoad ?? 0) / totalBar) * 100,
    waiting: ((b?.waiting ?? 0) / totalBar) * 100,
  };
  const ringDash = 2 * Math.PI * 36;
  const ringOffset = ringDash * (1 - pct / 100);
  const zones = ZONES;
  const onToggleSelected = (id: string, checked: boolean) =>
    setSelected(checked ? [...selected, id] : selected.filter((x) => x !== id));
  const labels = {
    parcelsLanded: t(lang, "parcelsLanded"),
    delivered: t(lang, "delivered"),
    onRoad: t(lang, "onRoad"),
    waiting: t(lang, "waiting"),
    needsYou: t(lang, "needsYou"),
    approve: t(lang, "approve"),
    assign: t(lang, "assign"),
    retry: t(lang, "retry"),
    allClear: t(lang, "allClear"),
    newShipment: t(lang, "newShipment"),
    shipments: t(lang, "shipments"),
    search: t(lang, "search"),
    allStatuses: t(lang, "allStatuses"),
    drivers: t(lang, "drivers"),
    selectDriver: t(lang, "selectDriver"),
    bulkAssign: t(lang, "bulkAssign"),
    fee: t(lang, "fee"),
    noShipmentsYet: t(lang, "noShipmentsYet"),
    noData: t(lang, "noData"),
    cashHeld: t(lang, "cashHeld"),
    importCsv: t(lang, "importCsv"),
    doneText: lang === "ar" ? "اكتمل" : "done",
  };
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cod: (minor: Parameters<typeof codText>[0], currency: Parameters<typeof codText>[1]) => codText(minor, currency, lang),
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
  };
  const onSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value);
  const onStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => setStatus(e.target.value);
  const onZoneChange = (e: React.ChangeEvent<HTMLSelectElement>) => setZone(e.target.value);
  const onDriverIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setDriverId(e.target.value);
  const onAssignToChange = (e: React.ChangeEvent<HTMLSelectElement>) => setAssignTo(e.target.value);
  const onAssignClick = () => assign.mutate({ shipmentIds: selected, driverId: assignTo });
  const onCsvChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => setCsv(e.target.value);
  const onImportCsvClick = () => importCsv.mutate(csv);
  return { lang, user, canBoard, b, drivers, shipments, status, zone, driverId, search, selected, assignTo, csv, msg, today, pct, needsYou, statusOptions, activeDrivers, barWidths, ringDash, ringOffset, zones, onToggleSelected, labels, format, onSearchChange, onStatusChange, onZoneChange, onDriverIdChange, onAssignToChange, onAssignClick, onCsvChange, onImportCsvClick };
}
