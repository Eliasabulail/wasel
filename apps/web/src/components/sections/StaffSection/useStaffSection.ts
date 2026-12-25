import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { realCompanies } from "@/lib/models/company";
import { useInviteStaffMutation } from "@/lib/queries/companies";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { canManage, useTenants } from "../shared";

export function useStaffSection() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [invite, setInvite] = useState({ name: "", email: "", role: "driver", password: "", tenantId: "" });
  const [msg, setMsg] = useState("");
  const inviteMut = useInviteStaffMutation({
    onSuccess: (r) => { setMsg(r.note); setInvite({ ...invite, password: "" }); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  const allowed = canManage(user?.role);
  const labels = {
    staffList: t(lang, "staffList"),
    noCompaniesYet: t(lang, "noCompaniesYet"),
    noData: t(lang, "noData"),
    inviteStaff: t(lang, "inviteStaff"),
    companies: t(lang, "companies"),
    initialPassword: t(lang, "initialPassword"),
  };
  const roleLabel = (role: string) => ROLE_LABEL[role]?.[lang] ?? role;
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); inviteMut.mutate(invite); };
  const onInviteTenantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setInvite({ ...invite, tenantId: e.target.value });
  const onInviteNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setInvite({ ...invite, name: e.target.value });
  const onInviteEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setInvite({ ...invite, email: e.target.value });
  const onInviteRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => setInvite({ ...invite, role: e.target.value });
  const onInvitePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => setInvite({ ...invite, password: e.target.value });
  const roleOptions = ["dispatcher", "accountant", "driver", "company_owner"];
  return { invite, inviteMut, roleOptions, allowed, lang, user, companies, msg, labels, roleLabel, onSubmit, onInviteTenantIdChange, onInviteNameChange, onInviteEmailChange, onInviteRoleChange, onInvitePasswordChange };
}
