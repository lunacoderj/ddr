/**
 * Edge-safe cryptographic helpers (Web Crypto API only — works in Cloudflare Workers & Node 22).
 * NEVER stores plaintext OTP codes, session tokens, refresh tokens, or workstation credentials.
 */

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomOpaqueToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateNumericOtp(): string {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return ((arr[0] ?? 0) % 1_000_000).toString().padStart(6, "0");
}

export function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith("bearer ")) return null;
  const token = trimmed.slice(7).trim();
  return token.length >= 16 ? token : null;
}

export const SESSION_TTL_SECONDS = 60 * 60; // 1 hour access token
export const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 day refresh token
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_DEFAULT_TTL_SECONDS = 300;
