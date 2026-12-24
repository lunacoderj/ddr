/**
 * Environment-based configuration for `@ddr/mobile`.
 * Only non-secret `EXPO_PUBLIC_*` values may ever be read here.
 */

export type MobileAppEnv = "development" | "staging" | "production";

export interface MobileConfig {
  appEnv: MobileAppEnv;
  apiBaseUrl: string | null;
  apiTimeoutMs: number;
  isBackendConfigured: boolean;
  isDevelopment: boolean;
}

function parseAppEnv(raw: string | undefined): MobileAppEnv {
  if (raw === "production" || raw === "staging") return raw;
  return "development";
}

function parseApiBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return trimmed.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function parseTimeout(raw: string | undefined): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1000 || num > 30000) return 8000;
  return Math.round(num);
}

export function buildMobileConfig(env: Record<string, string | undefined>): MobileConfig {
  const appEnv = parseAppEnv(env.EXPO_PUBLIC_APP_ENV);
  const apiBaseUrl = parseApiBaseUrl(env.EXPO_PUBLIC_API_BASE_URL);
  return {
    appEnv,
    apiBaseUrl,
    apiTimeoutMs: parseTimeout(env.EXPO_PUBLIC_API_TIMEOUT_MS),
    isBackendConfigured: apiBaseUrl !== null,
    isDevelopment: appEnv !== "production",
  };
}

export const mobileConfig: MobileConfig = buildMobileConfig({
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
  EXPO_PUBLIC_API_TIMEOUT_MS: process.env.EXPO_PUBLIC_API_TIMEOUT_MS,
});
