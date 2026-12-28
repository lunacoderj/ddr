import type { AppEnv } from "@ddr/contracts";
import type { OtpDispatchResult, SmsProvider } from "./types.ts";

interface ChallengeRecord {
  code: string;
  phoneE164: string;
  expiresAtMs: number;
  attempts: number;
}

const MAX_ATTEMPTS = 5;

function generateSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const num = (arr[0] ?? 0) % 1_000_000;
  return num.toString().padStart(6, "0");
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * STRICTLY ISOLATED DEVELOPMENT-ONLY OTP SIMULATOR.
 * Refuses to instantiate in production so it can never become a backdoor.
 */
export class DevOtpSimulator implements SmsProvider {
  readonly mode = "dev_simulator" as const;
  private readonly challenges = new Map<string, ChallengeRecord>();
  private readonly logCode: boolean;

  constructor(appEnv: AppEnv, nodeEnv: string | undefined, logCode: boolean) {
    if (appEnv === "production" || appEnv === "staging" || nodeEnv === "production") {
      throw new Error("SECURITY BLOCK: DevOtpSimulator cannot be initialized in staging or production.");
    }
    this.logCode = logCode;
  }

  async sendOtp(phoneE164: string, ttlSeconds: number): Promise<OtpDispatchResult> {
    const challengeId = crypto.randomUUID();
    const code = generateSixDigitOtp();
    const expiresAtMs = Date.now() + Math.max(30, ttlSeconds) * 1000;

    this.challenges.set(challengeId, {
      code,
      phoneE164,
      expiresAtMs,
      attempts: 0,
    });

    if (this.logCode) {
      // Dev-only terminal output; never runs in production.
      console.info(`[DEV_OTP_SIMULATOR] challenge=${challengeId} phone=${phoneE164} code=${code}`);
    }

    return {
      mode: this.mode,
      challengeId,
      expiresAtIso: new Date(expiresAtMs).toISOString(),
      devPreviewCode: code,
    };
  }

  async verifyOtp(challengeId: string, code: string): Promise<boolean> {
    const record = this.challenges.get(challengeId);
    if (!record) return false;
    if (Date.now() >= record.expiresAtMs) {
      this.challenges.delete(challengeId);
      return false;
    }
    record.attempts += 1;
    if (record.attempts > MAX_ATTEMPTS) {
      this.challenges.delete(challengeId);
      return false;
    }
    const ok = constantTimeEquals(record.code, code.trim());
    if (ok) {
      this.challenges.delete(challengeId);
    }
    return ok;
  }
}

/**
 * Production DLT SMS gateway placeholder (MSG91 / Fast2SMS / etc.).
 * Wire credentials and approved DLT templates in Phase 5/9/11.
 */
export class DltSmsProvider implements SmsProvider {
  readonly mode = "dlt_sms" as const;

  async sendOtp(): Promise<OtpDispatchResult> {
    throw new Error("DLT SMS gateway is not configured yet. Supply DLT provider credentials in Phase 9/11.");
  }

  async verifyOtp(): Promise<boolean> {
    throw new Error("DLT SMS OTP verification store is wired in Phase 5.");
  }
}
