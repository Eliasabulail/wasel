import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashHeldText, dateTimeText, initials, rateText } from "@/lib/models/format";
import { realCompanies } from "@/lib/models/company";
import { useCompanies } from "@/lib/queries/companies";
import { useCreateDriverMutation, useDriversAdmin } from "@/lib/queries/drivers";
import { t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";

export function useDriversScreen() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [zone, setZone] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    name: "", email: "", phone: "", password: "", zone: "", vehicle: "", plate: "", tenantId: "",
  });
  const canRead = !!user && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(user.role);
  const canManage = !!user && ["platform_admin", "company_owner", "dispatcher"].includes(user.role);
  const drivers = useDriversAdmin({ search, status, zone, tenantId }, canRead);
  const tenants = useCompanies(!!user && user.role === "platform_admin");
  const companies = realCompanies(tenants.data);
  const zones = [...new Set((drivers.data ?? []).map((d) => d.zone).filter(Boolean))];
  const create = useCreateDriverMutation({
    onSuccess: () => {
      setMsg(t(lang, "driverCreated"));
      setForm({ name: "", email: "", phone: "", password: "", zone: "", vehicle: "", plate: "", tenantId: "" });
      setShowForm(false);
      qc.invalidateQueries();
    },
    onError: (e: Error) => setMsg(e.message),
  });
  const rows = drivers.data ?? [];
  const driverMeta = (d: (typeof rows)[number]) =>
    [d.zone, d.vehicle, d.plate, user?.role === "platform_admin" ? d.tenantName : ""]
      .filter(Boolean).join(" · ") || d.tenantName;
  const callHref = (d: (typeof rows)[number]) => `tel:${d.phone}`;
  const labels = {
    drivers: t(lang, "drivers"),
    addDriver: t(lang, "addDriver"),
    readOnlyNote: t(lang, "readOnlyNote"),
    createDriver: t(lang, "createDriver"),
    company: t(lang, "company"),
    selectCompanyFirst: t(lang, "selectCompanyFirst"),
    driverName: t(lang, "driverName"),
    driverEmail: t(lang, "driverEmail"),
    phone: t(lang, "phone"),
    initialPassword: t(lang, "initialPassword"),
    zone: t(lang, "zone"),
    vehicle: t(lang, "vehicle"),
    plate: t(lang, "plate"),
    searchDrivers: t(lang, "searchDrivers"),
    allDrivers: t(lang, "allDrivers"),
    active: t(lang, "active"),
    inactive: t(lang, "inactive"),
    allCompanies: t(lang, "allCompanies"),
    noDriversYet: t(lang, "noDriversYet"),
    callDriver: t(lang, "callDriver"),
    stopsToday: t(lang, "stopsToday"),
    delivered: t(lang, "delivered"),
    successRateShort: t(lang, "successRateShort"),
    cashHeld: t(lang, "cashHeld"),
    todayStopsLabel: t(lang, "todayStopsLabel"),
    assignedLabel: t(lang, "assignedLabel"),
    failed: t(lang, "failed"),
    lastActivity: t(lang, "lastActivity"),
    never: t(lang, "never"),
  };
  const format = {
    cashHeld: (cash: Parameters<typeof cashHeldText>[0]) => cashHeldText(cash, lang),
    dateTime: (iso: string) => dateTimeText(iso, lang),
    rate: (rate?: number | null) => rateText(rate),
    initials: (name: string) => initials(name),
  };
  const onShowFormClick = () => setShowForm((v) => !v);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); create.mutate(form); };
  const onFormTenantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setForm({ ...form, tenantId: e.target.value });
  const onFormNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, name: e.target.value });
  const onFormEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, email: e.target.value });
  const onFormPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, phone: e.target.value });
  const onFormPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, password: e.target.value });
  const onFormZoneChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, zone: e.target.value });
  const onFormVehicleChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, vehicle: e.target.value });
  const onFormPlateChange = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, plate: e.target.value });
  const onSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value);
  const onStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => setStatus(e.target.value);
  const onTenantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setTenantId(e.target.value);
  const onZoneChange = (e: React.ChangeEvent<HTMLSelectElement>) => setZone(e.target.value);
  const onShowFormClick2 = () => setShowForm(true);
  return { user, canManage, drivers, companies, zones, rows, search, status, zone, tenantId, showForm, msg, form, create, driverMeta, callHref, labels, format, onShowFormClick, onSubmit, onFormTenantIdChange, onFormNameChange, onFormEmailChange, onFormPhoneChange, onFormPasswordChange, onFormZoneChange, onFormVehicleChange, onFormPlateChange, onSearchChange, onStatusChange, onTenantIdChange, onZoneChange, onShowFormClick2 };
}
