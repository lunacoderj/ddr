import type { PaymentProviderMode } from "@ddr/contracts";
import type { CreateOrderInput, CreatedPaymentOrder, PaymentProvider } from "./types.ts";

/**
 * Explicit fail-closed payment adapter when Razorpay keys are not set.
 * NEVER fabricates or mocks successful payments.
 */
export class UnconfiguredPaymentProvider implements PaymentProvider {
  readonly mode = "unconfigured" as const;

  async createOrder(): Promise<CreatedPaymentOrder> {
    throw new Error(
      "Payments are not configured. Set PAYMENT_PROVIDER=razorpay_test with Razorpay Test Mode keys (no mock payment success allowed).",
    );
  }

  async verifyWebhookSignature(): Promise<boolean> {
    throw new Error("Payment webhook verification unavailable: Razorpay webhook secret not configured.");
  }
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA.length !== normB.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Cloudflare Workers-compatible Razorpay REST adapter using Web Crypto HMAC-SHA256.
 * Works identically for Test Mode (`razorpay_test`) and Live Mode (`razorpay_live`).
 */
export class RazorpayPaymentProvider implements PaymentProvider {
  readonly mode: Exclude<PaymentProviderMode, "unconfigured">;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret?: string;

  constructor(options: {
    mode: Exclude<PaymentProviderMode, "unconfigured">;
    keyId: string;
    keySecret: string;
    webhookSecret?: string;
  }) {
    this.mode = options.mode;
    this.keyId = options.keyId;
    this.keySecret = options.keySecret;
    this.webhookSecret = options.webhookSecret;
  }

  async createOrder(input: CreateOrderInput): Promise<CreatedPaymentOrder> {
    if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise < 100) {
      throw new Error("Order amount must be an integer >= 100 paise (INR 1.00).");
    }

    const auth = btoa(`${this.keyId}:${this.keySecret}`);
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: "INR",
        receipt: input.receiptId,
        notes: input.notes ?? {},
      }),
    });

    if (!res.ok) {
      throw new Error(`Razorpay order creation failed (${res.status}).`);
    }

    const data = (await res.json()) as { id: string; amount: number; status: string };
    return {
      provider: this.mode,
      orderId: data.id,
      amountPaise: data.amount,
      currency: "INR",
      status: data.status,
    };
  }

  async verifyWebhookSignature(rawBody: string, signatureHeader: string): Promise<boolean> {
    if (!this.webhookSecret) {
      throw new Error("RAZORPAY_WEBHOOK_SECRET is required to verify webhook signatures.");
    }
    if (!signatureHeader) return false;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(this.webhookSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
    return constantTimeHexEqual(toHex(sig), signatureHeader);
  }
}
