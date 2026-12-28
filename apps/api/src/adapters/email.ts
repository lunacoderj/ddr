import type { AppEnv } from "@ddr/contracts";
import type { EmailMessage, EmailProvider } from "./types.ts";

/**
 * Development-only email logger. Strictly blocked in production.
 */
export class ConsoleEmailProvider implements EmailProvider {
  readonly mode = "console" as const;

  constructor(appEnv: AppEnv, nodeEnv: string | undefined) {
    if (appEnv === "production" || appEnv === "staging" || nodeEnv === "production") {
      throw new Error("SECURITY BLOCK: ConsoleEmailProvider cannot be initialized in staging or production.");
    }
  }

  async send(message: EmailMessage): Promise<{ accepted: boolean; id: string }> {
    const id = `dev-email-${crypto.randomUUID()}`;
    console.info(`[DEV_EMAIL_CONSOLE] id=${id} to=${message.to} subject="${message.subject}"`);
    return { accepted: true, id };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly mode = "resend" as const;
  private readonly apiKey: string;
  private readonly fromAddress: string;

  constructor(apiKey: string, fromAddress: string) {
    if (!apiKey.trim() || !fromAddress.trim()) {
      throw new Error("EMAIL_API_KEY and EMAIL_FROM are required for ResendEmailProvider.");
    }
    this.apiKey = apiKey.trim();
    this.fromAddress = fromAddress.trim();
  }

  async send(message: EmailMessage): Promise<{ accepted: boolean; id: string }> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: this.fromAddress,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`Resend API error (${res.status}).`);
    }
    const data = (await res.json()) as { id?: string };
    return { accepted: true, id: data.id ?? `resend-${crypto.randomUUID()}` };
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
