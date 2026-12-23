import type { ServerEnv } from "@ddr/contracts";
import type { WorkerBindings } from "../config/env.ts";
import { MemoryCacheProvider, UpstashCacheProvider } from "./cache.ts";
import { ConsoleEmailProvider, UnconfiguredProductionEmailProvider } from "./email.ts";
import { RazorpayPaymentProvider, UnconfiguredPaymentProvider } from "./payment.ts";
import { MemoryRateLimitProvider, UpstashRateLimitProvider } from "./rate-limit.ts";
import { DevOtpSimulator, DltSmsProvider } from "./sms.ts";
import { LocalDevStorageProvider, R2StorageProvider } from "./storage.ts";
import type {
  CacheProvider,
  EmailProvider,
  PaymentProvider,
  RateLimitProvider,
  SmsProvider,
  StorageProvider,
} from "./types.ts";

export interface AdapterBundle {
  storage: StorageProvider;
  cache: CacheProvider;
  rateLimit: RateLimitProvider;
  sms: SmsProvider;
  email: EmailProvider;
  payment: PaymentProvider;
  warnings: string[];
}

export function createAdapters(env: ServerEnv, bindings: WorkerBindings = {}): AdapterBundle {
  const warnings: string[] = [];

  // Storage
  let storage: StorageProvider;
  if (env.STORAGE_PROVIDER === "r2") {
    if (!bindings.MEDIA_BUCKET) {
      throw new Error("R2 storage selected but MEDIA_BUCKET binding is missing in wrangler.toml.");
    }
    storage = new R2StorageProvider(bindings.MEDIA_BUCKET);
  } else {
    storage = new LocalDevStorageProvider();
    warnings.push("Storage using ephemeral local/in-memory dev adapter (not persisted across restarts).");
  }

  // Cache
  let cache: CacheProvider;
  if (env.CACHE_PROVIDER === "upstash") {
    cache = new UpstashCacheProvider(env.UPSTASH_REDIS_REST_URL!, env.UPSTASH_REDIS_REST_TOKEN!);
  } else {
    cache = new MemoryCacheProvider();
    warnings.push("Cache using in-memory dev adapter (not shared across edge isolates).");
  }

  // Rate limit
  let rateLimit: RateLimitProvider;
  if (env.RATE_LIMIT_PROVIDER === "upstash") {
    rateLimit = new UpstashRateLimitProvider(
      env.UPSTASH_REDIS_REST_URL!,
      env.UPSTASH_REDIS_REST_TOKEN!,
    );
  } else {
    rateLimit = new MemoryRateLimitProvider();
    warnings.push("Rate limiting using in-memory dev adapter (not distributed).");
  }

  // SMS / OTP
  const sms: SmsProvider =
    env.OTP_PROVIDER === "dev_simulator"
      ? new DevOtpSimulator(env.APP_ENV, env.NODE_ENV, env.DEV_OTP_LOG_CODE)
      : new DltSmsProvider();
  if (env.OTP_PROVIDER === "dev_simulator") {
    warnings.push("OTP using isolated dev_simulator (blocked in production).");
  }

  // Email
  const email: EmailProvider =
    env.EMAIL_PROVIDER === "console"
      ? new ConsoleEmailProvider(env.APP_ENV, env.NODE_ENV)
      : new UnconfiguredProductionEmailProvider(env.EMAIL_PROVIDER);

  // Payment (never mocks success)
  let payment: PaymentProvider;
  if (env.PAYMENT_PROVIDER === "unconfigured") {
    payment = new UnconfiguredPaymentProvider();
    warnings.push("Payments unconfigured (no mock payment success allowed; configure Razorpay Test Mode in Phase 8).");
  } else {
    payment = new RazorpayPaymentProvider({
      mode: env.PAYMENT_PROVIDER,
      keyId: env.RAZORPAY_KEY_ID!,
      keySecret: env.RAZORPAY_KEY_SECRET!,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    });
  }

  return { storage, cache, rateLimit, sms, email, payment, warnings };
}
