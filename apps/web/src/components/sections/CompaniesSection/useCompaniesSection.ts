import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { realCompanies } from "@/lib/models/company";
import { useCreateCompanyMutation } from "@/lib/queries/companies";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { canManage, useTenants } from "../shared";

export function useCompaniesSection() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [company, setCompany] = useState({ name: "", branch: "", ownerName: "", ownerEmail: "", ownerPassword: "" });
  const [msg, setMsg] = useState("");
  const companyMut = useCreateCompanyMutation({
    onSuccess: (r) => {
      setMsg(`Company created: ${r.name}`);
      setCompany({ name: "", branch: "", ownerName: "", ownerEmail: "", ownerPassword: "" });
      qc.invalidateQueries();
    },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  const allowed = canManage(user?.role);
  const labels = {
    noCompaniesYet: t(lang, "noCompaniesYet"),
    merchant: t(lang, "merchant"),
    createCompany: t(lang, "createCompany"),
    companyName: t(lang, "companyName"),
    branch: t(lang, "branch"),
    ownerName: t(lang, "ownerName"),
    ownerEmail: t(lang, "ownerEmail"),
    initialPassword: t(lang, "initialPassword"),
    noData: t(lang, "noData"),
  };
  const roleLabel = (role: string) => ROLE_LABEL[role]?.[lang] ?? role;
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); companyMut.mutate(company); };
  const onCompanyNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setCompany({ ...company, name: e.target.value });
  const onCompanyBranchChange = (e: React.ChangeEvent<HTMLInputElement>) => setCompany({ ...company, branch: e.target.value });
  const onCompanyOwnerNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setCompany({ ...company, ownerName: e.target.value });
  const onCompanyOwnerEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => setCompany({ ...company, ownerEmail: e.target.value });
  const onCompanyOwnerPasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => setCompany({ ...company, ownerPassword: e.target.value });
  const merchantNames = (tn: (typeof companies)[number]) => tn.merchants.map((m) => m.name).join(", ");
  return { company, companyMut, merchantNames, allowed, lang, user, companies, msg, labels, roleLabel, onSubmit, onCompanyNameChange, onCompanyBranchChange, onCompanyOwnerNameChange, onCompanyOwnerEmailChange, onCompanyOwnerPasswordChange };
}
