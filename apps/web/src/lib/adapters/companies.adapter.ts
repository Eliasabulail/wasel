import { http, httpPost } from "../http.ts";
import type {
  Company, CreateCompanyInput, CreateMerchantInput, InviteStaffInput,
  MerchantOption,
} from "../models/company.ts";

type CompanyDto = Partial<Company> & { id: string; name: string };
export function mapCompany(dto: CompanyDto): Company {
  return {
    id: dto.id, name: dto.name, plan: dto.plan ?? "", branch: dto.branch ?? "",
    staff: dto.staff ?? [], merchants: dto.merchants ?? [],
  };
}

export const listCompanies = async (token: string | null) =>
  (await http<CompanyDto[]>("/v1/tenants", token)).map(mapCompany);

export const createCompany = (token: string | null, input: CreateCompanyInput) =>
  httpPost<{ name: string }>("/v1/tenants", token, input);

export const listMerchantOptions = (token: string | null) =>
  http<MerchantOption[]>("/v1/merchants", token);

export const createMerchant = (token: string | null, input: CreateMerchantInput) =>
  httpPost<{ name: string }>("/v1/merchants", token,
    { ...input, tenantId: input.tenantId || undefined });

export const inviteStaff = (token: string | null, input: InviteStaffInput) =>
  httpPost<{ note: string }>("/v1/tenants/staff", token,
    { ...input, tenantId: input.tenantId || undefined });
