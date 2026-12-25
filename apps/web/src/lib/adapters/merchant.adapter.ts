import { http, httpPost } from "../http.ts";
import type { ApiKey, Webhooks } from "../models/merchant.ts";

/** Shown to merchants as integration guidance on the merchant screen. */
export const CREATE_SHIPMENT_ENDPOINT_LABEL = "POST /v1/shipments";

export const listApiKeys = (token: string | null) =>
  http<ApiKey[]>("/v1/merchant/api-keys", token);

export const createApiKey = (token: string | null) =>
  httpPost<{ apiKey: string; note: string }>("/v1/merchant/api-keys", token,
    { label: "Store integration" });

type WebhooksDto = Partial<Webhooks>;
export const getWebhooks = async (token: string | null): Promise<Webhooks> => {
  const dto = await http<WebhooksDto>("/v1/merchant/webhooks", token);
  return { webhooks: dto.webhooks ?? [], deliveries: dto.deliveries ?? [] };
};

export const saveWebhook = (token: string | null, url: string) =>
  httpPost<{ url: string; secret: string }>("/v1/merchant/webhooks", token, { url });
