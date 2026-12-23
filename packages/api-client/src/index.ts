import type { HealthResponse } from "@ddr/contracts";

export interface ApiClientOptions {
  baseUrl: string;
  getAuthToken?: () => Promise<string | null> | string | null;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.body = body;
  }
}

export function createApiClient(options: ApiClientOptions) {
  const normalizedBase = options.baseUrl.replace(/\/+$/, "");

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = options.getAuthToken ? await options.getAuthToken() : null;
    const headers = new Headers(init?.headers);
    headers.set("Accept", "application/json");
    if (init?.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const res = await fetch(`${normalizedBase}${path}`, {
      ...init,
      headers,
    });

    const contentType = res.headers.get("content-type") ?? "";
    const payload: unknown = contentType.includes("application/json")
      ? await res.json()
      : await res.text();

    if (!res.ok) {
      throw new ApiClientError(`API request failed (${res.status})`, res.status, payload);
    }
    return payload as T;
  }

  return {
    health: () => request<HealthResponse>("/health"),
    request,
  };
}
