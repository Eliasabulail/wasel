export interface ApiKey {
  id: string; label: string; prefix: string; revoked: boolean;
}

export interface Webhooks {
  webhooks: { url: string; active: boolean }[];
  deliveries: {
    id: string; url: string; event: string; status: string;
    httpStatus?: number; error?: string;
  }[];
}
