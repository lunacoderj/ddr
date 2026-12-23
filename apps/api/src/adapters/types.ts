import type {
  CacheProviderMode,
  EmailProviderMode,
  OtpProviderMode,
  PaymentProviderMode,
  RateLimitProviderMode,
  StorageProviderMode,
} from "@ddr/contracts";

export interface CacheProvider {
  readonly mode: CacheProviderMode;
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtUnixMs: number;
}

export interface RateLimitProvider {
  readonly mode: RateLimitProviderMode;
  check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
}

export interface StoredObjectMeta {
  key: string;
  contentType: string;
  sizeBytes: number;
  storageMode: StorageProviderMode;
}

export interface StorageProvider {
  readonly mode: StorageProviderMode;
  put(key: string, body: ArrayBuffer | Uint8Array, contentType: string): Promise<StoredObjectMeta>;
  get(key: string): Promise<{ body: ArrayBuffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export interface OtpDispatchResult {
  mode: OtpProviderMode;
  challengeId: string;
  expiresAtIso: string;
  /**
   * Populated ONLY by the isolated dev simulator when explicitly running in
   * non-production environments. Never populated in production.
   */
  devPreviewCode?: string;
}

export interface SmsProvider {
  readonly mode: OtpProviderMode;
  sendOtp(phoneE164: string, ttlSeconds: number): Promise<OtpDispatchResult>;
  verifyOtp(challengeId: string, code: string): Promise<boolean>;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailProvider {
  readonly mode: EmailProviderMode;
  send(message: EmailMessage): Promise<{ accepted: boolean; id: string }>;
}

export interface CreateOrderInput {
  amountPaise: number;
  receiptId: string;
  notes?: Record<string, string>;
}

export interface CreatedPaymentOrder {
  provider: PaymentProviderMode;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  status: string;
}

export interface PaymentProvider {
  readonly mode: PaymentProviderMode;
  createOrder(input: CreateOrderInput): Promise<CreatedPaymentOrder>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): Promise<boolean>;
}
