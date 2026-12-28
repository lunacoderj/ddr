import type { ServerEnv } from "@ddr/contracts";
import type { WorkerBindings } from "../config/env.ts";
import { MemoryCacheProvider, UpstashCacheProvider } from "./cache.ts";
import { ConsoleEmailProvider, ResendEmailProvider, UnconfiguredProductionEmailProvider } from "./email.ts";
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

export function isHostedEnvironment(env: Pick<ServerEnv, "APP_ENV" | "NODE_ENV">): boolean {
  return env.APP_ENV === "production" || env.APP_ENV === "staging" || env.NODE_ENV === "production";
}

export function resolveStorageAdapter(
  env: ServerEnv,
  bindings: WorkerBindings = {},
  localFallback?: StorageProvider,
): StorageProvider {
  if (env.STORAGE_PROVIDER === "r2") {
    if (!bindings.MEDIA_BUCKET) {
      throw new Error("R2 storage selected (STORAGE_PROVIDER=r2) but MEDIA_BUCKET binding is missing in wrangler.toml.");
    }
    return new R2StorageProvider(bindings.MEDIA_BUCKET);
  }
  if (isHostedEnvironment(env)) {
    throw new Error("SECURITY BLOCK: local storage adapter is forbidden in staging and production (use r2).");
  }
  return localFallback ?? new LocalDevStorageProvider();
}

export function resolveEmailAdapter(env: ServerEnv): EmailProvider {
  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.EMAIL_API_KEY?.trim() || !env.EMAIL_FROM?.trim()) {
      if (isHostedEnvironment(env)) {
        throw new Error(
          "Email provider 'resend' requires EMAIL_API_KEY and EMAIL_FROM in staging and production.",
        );
      }
      return new UnconfiguredProductionEmailProvider("resend");
    }
    return new ResendEmailProvider(env.EMAIL_API_KEY, env.EMAIL_FROM);
  }
  if (env.EMAIL_PROVIDER === "console") {
    return new ConsoleEmailProvider(env.APP_ENV, env.NODE_ENV);
  }
  return new UnconfiguredProductionEmailProvider("smtp");
}

export function createAdapters(env: ServerEnv, bindings: WorkerBindings = {}): AdapterBundle {
  const warnings: string[] = [];

  // Storage (fail-closed: never fall back to local when r2 is selected or in staging/production)
  const storage = resolveStorageAdapter(env, bindings);
  if (storage.mode === "local") {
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
    warnings.push("OTP using isolated dev_simulator (blocked in staging and production).");
  }

  // Email (fail-closed: never silently fall back to ConsoleEmailProvider)
  const email = resolveEmailAdapter(env);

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
