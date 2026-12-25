/** View model for a company (tenant) with its staff and merchants. */
export interface Company {
  id: string; name: string; plan: string; branch: string;
  staff: { id: string; name: string; email: string; role: string }[];
  merchants: { id: string; name: string }[];
}

/** Companies without the platform pseudo-tenant. */
export const realCompanies = (companies?: Company[]) =>
  (companies ?? []).filter((c) => c.id !== "platform");

export interface MerchantOption {
  id: string; name: string;
}

export interface CreateCompanyInput {
  name: string; branch: string; ownerName: string; ownerEmail: string;
  ownerPassword: string;
}

export interface CreateMerchantInput {
  name: string; contact: string; tenantId: string;
}

export interface InviteStaffInput {
  name: string; email: string; role: string; password: string; tenantId: string;
}
