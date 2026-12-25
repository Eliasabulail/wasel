import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { realCompanies } from "@/lib/models/company";
import { useCreateMerchantMutation } from "@/lib/queries/companies";
import { ROLE_LABEL, t } from "@/lib/i18n";
import { useUi } from "@/stores/ui";
import { canManage, useTenants } from "../shared";

export function useMerchantsSection() {
  const { lang, user } = useUi();
  const qc = useQueryClient();
  const tenants = useTenants();
  const [merchant, setMerchant] = useState({ name: "", contact: "", tenantId: "" });
  const [msg, setMsg] = useState("");
  const merchantMut = useCreateMerchantMutation({
    onSuccess: (r) => { setMsg(`Merchant added: ${r.name}`); setMerchant({ name: "", contact: "", tenantId: "" }); qc.invalidateQueries(); },
    onError: (e: Error) => setMsg(e.message),
  });
  const companies = realCompanies(tenants.data);
  const allowed = canManage(user?.role);
  const labels = {
    noCompaniesYet: t(lang, "noCompaniesYet"),
    addMerchant: t(lang, "addMerchant"),
    companies: t(lang, "companies"),
    merchantName: t(lang, "merchantName"),
    contact: t(lang, "contact"),
    noData: t(lang, "noData"),
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); merchantMut.mutate(merchant); };
  const onMerchantTenantIdChange = (e: React.ChangeEvent<HTMLSelectElement>) => setMerchant({ ...merchant, tenantId: e.target.value });
  const onMerchantNameChange = (e: React.ChangeEvent<HTMLInputElement>) => setMerchant({ ...merchant, name: e.target.value });
  const onMerchantContactChange = (e: React.ChangeEvent<HTMLInputElement>) => setMerchant({ ...merchant, contact: e.target.value });
  const merchantNames = (tn: (typeof companies)[number]) => tn.merchants.map((m) => m.name).join(", ");
  return { merchant, merchantMut, merchantNames, allowed, lang, user, companies, msg, labels, onSubmit, onMerchantTenantIdChange, onMerchantNameChange, onMerchantContactChange };
}
