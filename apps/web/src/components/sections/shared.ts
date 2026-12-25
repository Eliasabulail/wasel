/** Shared permission/tenant helpers for the More sections (not a component). */
import { useCompanies } from "@/lib/queries/companies";
import { useUi } from "@/stores/ui";

export const canManage = (role?: string) => role === "platform_admin" || role === "company_owner";
export const canReport = (role?: string) =>
  !!role && ["platform_admin", "company_owner", "dispatcher", "accountant"].includes(role);

export function useTenants() {
  const user = useUi((s) => s.user);
  return useCompanies(!!user && canManage(user.role));
}
