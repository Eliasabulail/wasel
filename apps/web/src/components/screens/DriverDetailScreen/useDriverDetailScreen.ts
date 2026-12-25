import { use, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  cashHeldText, codText, dateText, dateTimeText, initials, minorInputText,
  moneyText, rateText,
} from "@/lib/models/format";
import { useApproveHandoverMutation } from "@/lib/queries/cash";
import {
  useAssignToDriverMutation, useDriverDetail, useResetDriverPasswordMutation,
  useSetDriverActiveMutation, useUnassignFromDriverMutation,
  useUpdateDriverMutation,
} from "@/lib/queries/drivers";
import { STATUS_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useDriverDetailScreen(params: Promise<{ id: string }>) {
  const { id } = use(params);
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [edit, setEdit] = useState({ name: "", email: "", phone: "", zone: "", vehicle: "", plate: "" });
  const [newPassword, setNewPassword] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [received, setReceived] = useState<Record<string, string>>({});
  const canRead = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const detail = useDriverDetail(id, canRead);
  const d = detail.data;
  useEffect(() => {
    if (d) setEdit({ name: d.name, email: d.email, phone: d.phone, zone: d.zone, vehicle: d.vehicle, plate: d.plate });
  }, [d?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (m: string) => { setMsg(m); qc.invalidateQueries(); };
  const fail = (e: Error) => setMsg(e.message);
  const saveEdit = useUpdateDriverMutation(id, {
    onSuccess: () => { setShowEdit(false); done(t(lang, "saveChanges") + " ✓"); }, onError: fail,
  });
  const toggleActive = useSetDriverActiveMutation(id, {
    onSuccess: (r) => done(d?.active
      ? `${t(lang, "deactivate")} ✓ · ${r.unassignedCount} → ${t(lang, "unassignedPool")}${r.stillWithDriver ? ` · ${r.stillWithDriver} ${t(lang, "onRoad")}` : ""}`
      : `${t(lang, "activate")} ✓`),
    onError: fail,
  });
  const resetPw = useResetDriverPasswordMutation(id, {
    onSuccess: () => { setNewPassword(""); done(t(lang, "passwordResetDone")); }, onError: fail,
  });
  const assign = useAssignToDriverMutation(id, {
    onSuccess: (r) => {
      const ok = r.results.filter((x) => x.ok).length;
      const bad = r.results.filter((x) => !x.ok).map((x) => x.error).join("; ");
      setSelected([]);
      done(`${t(lang, "assign")} ✓ ${ok}${bad ? ` · ${bad}` : ""}`);
    },
    onError: fail,
  });
  const unassign = useUnassignFromDriverMutation(id, {
    onSuccess: () => done(`${t(lang, "removeStop")} ✓`), onError: fail,
  });
  const approve = useApproveHandoverMutation({
    onSuccess: () => done(`${t(lang, "approve")} ✓`), onError: fail,
  });
  const canManage = !!d?.canManage;
  const canApprove = !!user && ["accountant", "company_owner", "platform_admin"].includes(user.role);
  const heroStats = d ? [
    [String(d.stopsToday), t(lang, "stopsToday")],
    [String(d.deliveredToday), t(lang, "delivered")],
    [rateText(d.successRate), t(lang, "successRateShort")],
    [cashHeldText(d.cashHeld, lang), t(lang, "cashHeld")],
  ] : [];
  const performanceStats = d ? [
    [String(d.totalDelivered), t(lang, "totalDelivered")],
    [String(d.totalFailed), t(lang, "failed")],
    [String(d.attempts), t(lang, "attemptsLabel")],
    [rateText(d.successRate), t(lang, "successRate")],
  ] : [];
  const failureReasonRows = d ? Object.entries(d.failureReasons).map(([key, count]) => ({ key, label: key.replaceAll("_", " "), count })) : [];
  const metaLine = d ? [d.tenantName, d.zone, d.vehicle, d.plate].filter(Boolean).join(" · ") : "";
  const lastActivityText = d?.lastActivityAt ? dateTimeText(d.lastActivityAt, lang) : t(lang, "never");
  const callHref = d?.phone ? `tel:${d.phone}` : "";
  const onToggleSelected = (id: string, checked: boolean) =>
    setSelected(checked ? [...selected, id] : selected.filter((x) => x !== id));
  const onUnassignStop = (shipmentId: string) => unassign.mutate(shipmentId);
  const onApproveHandover = (h: NonNullable<typeof d>["handovers"][number]) =>
    approve.mutate({ handover: h, receivedText: received[h.id] });
  const onReceivedChange = (id: string, value: string) => setReceived({ ...received, [id]: value });
  const labels = {
    backToDrivers: t(lang, "backToDrivers"),
    active: t(lang, "active"),
    inactive: t(lang, "inactive"),
    lastActivity: t(lang, "lastActivity"),
    never: t(lang, "never"),
    stopsToday: t(lang, "stopsToday"),
    delivered: t(lang, "delivered"),
    successRateShort: t(lang, "successRateShort"),
    cashHeld: t(lang, "cashHeld"),
    callDriver: t(lang, "callDriver"),
    editDriver: t(lang, "editDriver"),
    driverName: t(lang, "driverName"),
    driverEmail: t(lang, "driverEmail"),
    phone: t(lang, "phone"),
    zone: t(lang, "zone"),
    vehicle: t(lang, "vehicle"),
    plate: t(lang, "plate"),
    saveChanges: t(lang, "saveChanges"),
    todayStops: t(lang, "todayStops"),
    noData: t(lang, "noData"),
    removeStop: t(lang, "removeStop"),
    assignShipments: t(lang, "assignShipments"),
    unassignedPool: t(lang, "unassignedPool"),
    deactivateNote: t(lang, "deactivateNote"),
    assignSelectedTo: t(lang, "assignSelectedTo"),
    performance: t(lang, "performance"),
    totalDelivered: t(lang, "totalDelivered"),
    failed: t(lang, "failed"),
    attemptsLabel: t(lang, "attemptsLabel"),
    successRate: t(lang, "successRate"),
    failureReasons: t(lang, "failureReasons"),
    cash: t(lang, "cash"),
    handoversLabel: t(lang, "handoversLabel"),
    pending: t(lang, "pending"),
    approved: t(lang, "approved"),
    expected: t(lang, "expected"),
    received: t(lang, "received"),
    approve: t(lang, "approve"),
    historyLabel: t(lang, "historyLabel"),
    resetPassword: t(lang, "resetPassword"),
    resetPasswordNote: t(lang, "resetPasswordNote"),
    newPassword: t(lang, "newPassword"),
    deactivate: t(lang, "deactivate"),
    activate: t(lang, "activate"),
  };
  const statusLabel = (status: string) => STATUS_LABEL[status]?.[lang] ?? status;
  const format = {
    money: (minor: Parameters<typeof moneyText>[0], currency: Parameters<typeof moneyText>[1]) => moneyText(minor, currency, lang),
    cod: (minor: Parameters<typeof codText>[0], currency: Parameters<typeof codText>[1]) => codText(minor, currency, lang),
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
    dateTime: (iso: string) => dateTimeText(iso, lang),
    date: (iso: string) => dateText(iso, lang),
    minorInput: (minor: Parameters<typeof minorInputText>[0], currency: Parameters<typeof minorInputText>[1]) => minorInputText(minor, currency),
    rate: (rate?: number | null) => rateText(rate),
    initials: (name: string) => initials(name),
  };
  const onShowEditClick = () => setShowEdit((v) => !v);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); saveEdit.mutate(edit); };
  const onEditNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, name: e.target.value });
  const onEditEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, email: e.target.value });
  const onEditPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, phone: e.target.value });
  const onEditZoneChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, zone: e.target.value });
  const onEditVehicleChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, vehicle: e.target.value });
  const onEditPlateChange = (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, plate: e.target.value });
  const onAssignClick = () => assign.mutate(selected);
  const onNewPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => setNewPassword(e.target.value);
  const onResetPwClick = () => resetPw.mutate(newPassword);
  const onToggleActiveClick = () => { if (d) toggleActive.mutate(!d.active); };
  return { d, detail, msg, showEdit, edit, newPassword, selected, received, canManage, canApprove, assign, unassign, approve, resetPw, toggleActive, saveEdit, heroStats, performanceStats, failureReasonRows, metaLine, lastActivityText, callHref, onToggleSelected, onUnassignStop, onApproveHandover, onReceivedChange, labels, statusLabel, format, onShowEditClick, onSubmit, onEditNameChange, onEditEmailChange, onEditPhoneChange, onEditZoneChange, onEditVehicleChange, onEditPlateChange, onAssignClick, onNewPasswordChange, onResetPwClick, onToggleActiveClick };
}
