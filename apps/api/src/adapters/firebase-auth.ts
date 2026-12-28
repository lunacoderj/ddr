import type { AppEnv } from "@ddr/contracts";
import { hashPasswordPbkdf2, verifyPasswordPbkdf2 } from "../services/password-crypto.ts";

export interface FirebaseServiceAccountConfig {
  projectId: string;
  clientEmail: string;
  privateKeyPem: string;
}

export interface FirebaseAuthProvider {
  readonly mode: "local_dev_simulator" | "firebase_rest";
  createEmailUser(input: {
    email: string;
    password: string;
    displayName: string;
    emailVerified: boolean;
  }): Promise<{ firebaseUid: string }>;
  verifyEmailPassword(input: {
    email: string;
    password: string;
  }): Promise<{ ok: true; firebaseUid: string } | { ok: false }>;
  updatePassword(input: { firebaseUid: string; newPassword: string }): Promise<boolean>;
  deleteUser(input: { firebaseUid: string }): Promise<boolean>;
}

interface DevUserEntry {
  firebaseUid: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  iterations: number;
  emailVerified: boolean;
}

/**
 * Isolated local/offline Firebase Auth adapter for development & PGlite automated tests.
 * Stores PBKDF2-SHA256 hashes ONLY (zero plaintext passwords).
 * STRICTLY throws if instantiated in production!
 */
export class LocalDevFirebaseAuthAdapter implements FirebaseAuthProvider {
  readonly mode = "local_dev_simulator" as const;
  private readonly usersByEmail = new Map<string, DevUserEntry>();
  private readonly usersByUid = new Map<string, DevUserEntry>();

  constructor(appEnv: AppEnv, nodeEnv?: string) {
    if (appEnv === "production" || appEnv === "staging" || nodeEnv === "production") {
      throw new Error(
        "SECURITY BLOCK: LocalDevFirebaseAuthAdapter cannot be used in staging or production.",
      );
    }
  }

  async createEmailUser(input: {
    email: string;
    password: string;
    displayName: string;
    emailVerified: boolean;
  }): Promise<{ firebaseUid: string }> {
    const norm = input.email.trim().toLowerCase();
    const existing = this.usersByEmail.get(norm);
    const hashed = await hashPasswordPbkdf2(input.password);
    const entry: DevUserEntry = {
      firebaseUid: existing?.firebaseUid ?? `dev-fb-${crypto.randomUUID()}`,
      email: norm,
      passwordHash: hashed.hashHex,
      passwordSalt: hashed.saltHex,
      iterations: hashed.iterations,
      emailVerified: input.emailVerified,
    };
    this.usersByEmail.set(norm, entry);
    this.usersByUid.set(entry.firebaseUid, entry);
    return { firebaseUid: entry.firebaseUid };
  }

  async verifyEmailPassword(input: {
    email: string;
    password: string;
  }): Promise<{ ok: true; firebaseUid: string } | { ok: false }> {
    const entry = this.usersByEmail.get(input.email.trim().toLowerCase());
    if (!entry) return { ok: false };
    const valid = await verifyPasswordPbkdf2(
      input.password,
      entry.passwordHash,
      entry.passwordSalt,
      entry.iterations,
    );
    return valid ? { ok: true, firebaseUid: entry.firebaseUid } : { ok: false };
  }

  async updatePassword(input: { firebaseUid: string; newPassword: string }): Promise<boolean> {
    const entry = this.usersByUid.get(input.firebaseUid);
    if (!entry) return false;
    const hashed = await hashPasswordPbkdf2(input.newPassword);
    entry.passwordHash = hashed.hashHex;
    entry.passwordSalt = hashed.saltHex;
    entry.iterations = hashed.iterations;
    return true;
  }

  async deleteUser(input: { firebaseUid: string }): Promise<boolean> {
    const entry = this.usersByUid.get(input.firebaseUid);
    if (!entry) return false;
    this.usersByUid.delete(entry.firebaseUid);
    this.usersByEmail.delete(entry.email);
    return true;
  }
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToPkcs8Bytes(pem: string): Uint8Array {
  const cleaned = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(cleaned);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Edge-safe Firebase Identity Toolkit REST + Google OAuth2 Service Account JWT adapter.
 * Zero Node-only `firebase-admin` SDK — fully Cloudflare Workers compatible (Web Crypto RS256).
 * Requires `FIREBASE_WEB_API_KEY` for user sign-in/sign-up, plus service-account credentials
 * (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) for privileged
 * admin `accounts:update` (password reset) and `accounts:delete` (orphan cleanup).
 */
export class FirebaseIdentityToolkitAdapter implements FirebaseAuthProvider {
  readonly mode = "firebase_rest" as const;
  private readonly apiKey: string;
  private readonly serviceAccount?: FirebaseServiceAccountConfig;
  private cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

  constructor(apiKey: string, serviceAccount?: FirebaseServiceAccountConfig) {
    if (!apiKey.trim()) {
      throw new Error("FIREBASE_WEB_API_KEY is required for FirebaseIdentityToolkitAdapter.");
    }
    this.apiKey = apiKey.trim();
    if (
      serviceAccount?.projectId?.trim() &&
      serviceAccount.clientEmail?.trim() &&
      serviceAccount.privateKeyPem?.trim()
    ) {
      this.serviceAccount = {
        projectId: serviceAccount.projectId.trim(),
        clientEmail: serviceAccount.clientEmail.trim(),
        privateKeyPem: serviceAccount.privateKeyPem,
      };
    }
  }

  private async getAdminAccessToken(): Promise<string> {
    if (!this.serviceAccount) {
      throw new Error(
        "Firebase Admin operation requires FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.",
      );
    }
    if (this.cachedAccessToken && this.cachedAccessToken.expiresAtMs > Date.now() + 60_000) {
      return this.cachedAccessToken.token;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const headerB64 = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claimsB64 = base64UrlEncode(
      JSON.stringify({
        iss: this.serviceAccount.clientEmail,
        scope: "https://www.googleapis.com/auth/identitytoolkit",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      }),
    );
    const signingInput = `${headerB64}.${claimsB64}`;
    const pkcs8 = pemToPkcs8Bytes(this.serviceAccount.privateKeyPem);
    const pkcs8Buf = new ArrayBuffer(pkcs8.byteLength);
    new Uint8Array(pkcs8Buf).set(pkcs8);

    const cryptoKey = await globalThis.crypto.subtle.importKey(
      "pkcs8",
      pkcs8Buf,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sigBuf = await globalThis.crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      new TextEncoder().encode(signingInput),
    );
    const assertion = `${signingInput}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
    if (!tokenRes.ok) {
      throw new Error(`Google OAuth2 token exchange failed (${tokenRes.status}).`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
    if (!tokenJson.access_token) {
      throw new Error("Google OAuth2 token response missing access_token.");
    }
    const ttlSec =
      typeof tokenJson.expires_in === "number" &&
      Number.isFinite(tokenJson.expires_in) &&
      tokenJson.expires_in > 120
        ? tokenJson.expires_in
        : 3600;
    this.cachedAccessToken = {
      token: tokenJson.access_token,
      expiresAtMs: Date.now() + ttlSec * 1000,
    };
    return tokenJson.access_token;
  }

  async createEmailUser(input: {
    email: string;
    password: string;
    displayName: string;
    emailVerified: boolean;
  }): Promise<{ firebaseUid: string }> {
    // Prefer Admin endpoint when service account is available so emailVerified is honored authoritatively.
    if (this.serviceAccount) {
      const token = await this.getAdminAccessToken();
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(this.serviceAccount.projectId)}/accounts`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            email: input.email,
            password: input.password,
            displayName: input.displayName,
            emailVerified: input.emailVerified,
          }),
        },
      );
      if (!res.ok) throw new Error(`Firebase Admin createUser failed (${res.status}).`);
      const json = (await res.json()) as { localId?: string };
      if (!json.localId) throw new Error("Firebase response missing localId.");
      return { firebaseUid: json.localId };
    }

    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          displayName: input.displayName,
          returnSecureToken: false,
        }),
      },
    );
    if (!res.ok) {
      throw new Error(`Firebase signUp failed (${res.status}).`);
    }
    const json = (await res.json()) as { localId?: string };
    if (!json.localId) throw new Error("Firebase response missing localId.");
    return { firebaseUid: json.localId };
  }

  async verifyEmailPassword(input: {
    email: string;
    password: string;
  }): Promise<{ ok: true; firebaseUid: string } | { ok: false }> {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(this.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: input.email,
          password: input.password,
          returnSecureToken: true,
        }),
      },
    );
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as { localId?: string };
    return json.localId ? { ok: true, firebaseUid: json.localId } : { ok: false };
  }

  async updatePassword(input: { firebaseUid: string; newPassword: string }): Promise<boolean> {
    const token = await this.getAdminAccessToken();
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(this.serviceAccount!.projectId)}/accounts:update`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          localId: input.firebaseUid,
          password: input.newPassword,
        }),
      },
    );
    if (res.status === 401) {
      this.cachedAccessToken = null;
      return false;
    }
    if (!res.ok) return false;
    const json = (await res.json()) as { localId?: string };
    // Strictly confirm Firebase updated the exact requested UID
    return json.localId === input.firebaseUid;
  }

  async deleteUser(input: { firebaseUid: string }): Promise<boolean> {
    try {
      const token = await this.getAdminAccessToken();
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(this.serviceAccount!.projectId)}/accounts:delete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ localId: input.firebaseUid }),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  }
}
