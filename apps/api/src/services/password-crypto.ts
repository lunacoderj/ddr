import { constantTimeEquals } from "./auth-crypto.ts";

/**
 * Cloudflare Workers & Node 22 compatible Web Crypto helpers for:
 *   1. Salted PBKDF2-SHA256 password hashing (accountant verifier — zero plaintext!)
 *   2. ECDSA P-256 device-key signature verification (accountant workstation binding)
 *
 * ZERO native Node addons (no bcrypt/argon2) so Workers dry-run & edge runtime stay clean.
 */

export const DEFAULT_PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const normalized = b64.replace(/-/g, "+").replace(/_/g, "/").trim();
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + "=".repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function hashPasswordPbkdf2(
  password: string,
  saltHex?: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<{ hashHex: string; saltHex: string; iterations: number }> {
  const saltBytes = saltHex
    ? hexToBytes(saltHex)
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltBuf = new ArrayBuffer(saltBytes.byteLength);
  new Uint8Array(saltBuf).set(saltBytes);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBuf, iterations },
    keyMaterial,
    256,
  );
  return {
    hashHex: bytesToHex(new Uint8Array(bits)),
    saltHex: bytesToHex(saltBytes),
    iterations,
  };
}

export async function verifyPasswordPbkdf2(
  password: string,
  storedHashHex: string,
  storedSaltHex: string,
  iterations: number,
): Promise<boolean> {
  const derived = await hashPasswordPbkdf2(password, storedSaltHex, iterations);
  return constantTimeEquals(derived.hashHex, storedHashHex);
}

/**
 * Verifies a base64-encoded ECDSA P-256 SHA-256 signature over a challenge string
 * using the enrolled base64 SPKI public key stored in `accountant_workstations`.
 */
export async function verifyEcdsaP256Signature(
  publicKeySpkiB64: string,
  challenge: string,
  signatureB64: string,
): Promise<boolean> {
  try {
    const spkiBytes = base64ToBytes(publicKeySpkiB64);
    const spkiBuf = new ArrayBuffer(spkiBytes.byteLength);
    new Uint8Array(spkiBuf).set(spkiBytes);
    const sigBytes = base64ToBytes(signatureB64);
    const sigBuf = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuf).set(sigBytes);
    const pubKey = await globalThis.crypto.subtle.importKey(
      "spki",
      spkiBuf,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    return await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pubKey,
      sigBuf,
      new TextEncoder().encode(challenge),
    );
  } catch {
    return false;
  }
}

export function generateActivationCredential(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, avoids O/0/I/1 confusion
  const bytes = new Uint8Array(16); // 16 chars x 5 bits = 80 bits entropy (F2-6)
  globalThis.crypto.getRandomValues(bytes);
  let out = "DDR-";
  for (let i = 0; i < bytes.length; i++) {
    if (i > 0 && i % 4 === 0) out += "-";
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}
