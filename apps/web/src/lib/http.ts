/** Transport only: base URL, auth header, error normalization.
 *  Endpoint paths and payloads belong to lib/adapters/*.adapter.ts —
 *  pages and components must not import this module directly. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function http<T>(path: string, token?: string | null, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new HttpError(data.message ?? `Request failed (${res.status})`, res.status);
  return data;
}

export const httpPost = <T,>(path: string, token: string | null, body: unknown) =>
  http<T>(path, token, { method: "POST", body: JSON.stringify(body) });

export const httpPatch = <T,>(path: string, token: string | null, body: unknown) =>
  http<T>(path, token, { method: "PATCH", body: JSON.stringify(body) });
