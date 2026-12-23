import type { AppEnv } from "@ddr/contracts";
import type { EmailMessage, EmailProvider } from "./types.ts";

/**
 * Development-only email logger. Strictly blocked in production.
 */
export class ConsoleEmailProvider implements EmailProvider {
  readonly mode = "console" as const;

  constructor(appEnv: AppEnv, nodeEnv: string | undefined) {
    if (appEnv === "production" || nodeEnv === "production") {
      throw new Error("SECURITY BLOCK: ConsoleEmailProvider cannot be initialized in production.");
    }
  }

  async send(message: EmailMessage): Promise<{ accepted: boolean; id: string }> {
    const id = `dev-email-${crypto.randomUUID()}`;
    console.info(`[DEV_EMAIL_CONSOLE] id=${id} to=${message.to} subject="${message.subject}"`);
    return { accepted: true, id };
  }
}

export class UnconfiguredProductionEmailProvider implements EmailProvider {
  readonly mode: "smtp" | "resend";

  constructor(mode: "smtp" | "resend") {
    this.mode = mode;
  }

  async send(): Promise<{ accepted: boolean; id: string }> {
    throw new Error(`Email provider '${this.mode}' is not configured yet (Phase 9).`);
  }
}
