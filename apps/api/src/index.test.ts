import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createAdapters } from "./adapters/index.ts";
import { RazorpayPaymentProvider } from "./adapters/payment.ts";
import { DevOtpSimulator } from "./adapters/sms.ts";
import { loadServerEnv } from "./config/env.ts";
import { createApp } from "./index.ts";

describe("Phase 0 env safety guards", () => {
  it("accepts free-first development defaults", () => {
    const env = loadServerEnv({ APP_ENV: "development" });
    assert.equal(env.STORAGE_PROVIDER, "local");
    assert.equal(env.CACHE_PROVIDER, "memory");
    assert.equal(env.RATE_LIMIT_PROVIDER, "memory");
    assert.equal(env.OTP_PROVIDER, "dev_simulator");
    assert.equal(env.EMAIL_PROVIDER, "console");
    assert.equal(env.PAYMENT_PROVIDER, "unconfigured");
  });

  it("rejects dev_simulator OTP, console email, local storage, memory cache/ratelimit, and razorpay_test in production", () => {
    assert.throws(
      () =>
        loadServerEnv({
          APP_ENV: "production",
          OTP_PROVIDER: "dev_simulator",
          EMAIL_PROVIDER: "console",
          STORAGE_PROVIDER: "local",
          CACHE_PROVIDER: "memory",
          RATE_LIMIT_PROVIDER: "memory",
          PAYMENT_PROVIDER: "razorpay_test",
        }),
      /Invalid server environment configuration/,
    );
  });

  it("rejects razorpay test key when PAYMENT_PROVIDER=razorpay_live", () => {
    assert.throws(
      () =>
        loadServerEnv({
          APP_ENV: "production",
          STORAGE_PROVIDER: "r2",
          CACHE_PROVIDER: "upstash",
          RATE_LIMIT_PROVIDER: "upstash",
          UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
          UPSTASH_REDIS_REST_TOKEN: "placeholder-token",
          OTP_PROVIDER: "dlt_sms",
          EMAIL_PROVIDER: "resend",
          EMAIL_API_KEY: "placeholder-resend-key",
          EMAIL_FROM: "noreply@example.invalid",
          PAYMENT_PROVIDER: "razorpay_live",
          RAZORPAY_KEY_ID: "rzp_test_12345",
          RAZORPAY_KEY_SECRET: "secret",
          RAZORPAY_WEBHOOK_SECRET: "whsec",
        }),
      /Razorpay test key cannot be used/,
    );
  });
});

describe("Phase 0 adapters", () => {
  it("DevOtpSimulator refuses to construct in production", () => {
    assert.throws(() => new DevOtpSimulator("production", "production", false), /SECURITY BLOCK/);
  });

  it("DevOtpSimulator generates and verifies 6-digit OTP in dev and consumes challenge", async () => {
    const sim = new DevOtpSimulator("development", "development", false);
    const dispatch = await sim.sendOtp("+919000000000", 120);
    assert.match(dispatch.devPreviewCode ?? "", /^\d{6}$/);
    assert.equal(await sim.verifyOtp(dispatch.challengeId, "000000" === dispatch.devPreviewCode ? "111111" : "000000"), false);
    assert.equal(await sim.verifyOtp(dispatch.challengeId, dispatch.devPreviewCode!), true);
    // Single-use challenge must be invalid after successful verification
    assert.equal(await sim.verifyOtp(dispatch.challengeId, dispatch.devPreviewCode!), false);
  });

  it("Unconfigured payment adapter throws instead of mocking success", async () => {
    const env = loadServerEnv({ APP_ENV: "development" });
    const bundle = createAdapters(env);
    await assert.rejects(
      () => bundle.payment.createOrder({ amountPaise: 50000, receiptId: "rcpt_test" }),
      /no mock payment success/,
    );
  });

  it("Razorpay adapter verifies HMAC-SHA256 webhook signature using Web Crypto", async () => {
    const secret = "test_webhook_secret_only";
    const body = JSON.stringify({ event: "payment.captured" });
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
    const validSig = Array.from(new Uint8Array(mac))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const provider = new RazorpayPaymentProvider({
      mode: "razorpay_test",
      keyId: "rzp_test_dummy",
      keySecret: "dummy",
      webhookSecret: secret,
    });
    assert.equal(await provider.verifyWebhookSignature(body, validSig), true);
    assert.equal(await provider.verifyWebhookSignature(body, "deadbeef"), false);
  });

  it("Memory cache and rate limiter work in dev", async () => {
    const env = loadServerEnv({ APP_ENV: "development" });
    const { cache, rateLimit, storage } = createAdapters(env);
    await cache.set("k1", { ok: true }, 60);
    assert.deepEqual(await cache.get("k1"), { ok: true });
    await cache.del("k1");
    assert.equal(await cache.get("k1"), null);

    assert.equal((await rateLimit.check("ip:1", 2, 60)).allowed, true);
    assert.equal((await rateLimit.check("ip:1", 2, 60)).allowed, true);
    assert.equal((await rateLimit.check("ip:1", 2, 60)).allowed, false);

    const payload = new TextEncoder().encode("hello");
    await storage.put("test.txt", payload, "text/plain");
    const got = await storage.get("test.txt");
    assert.equal(got?.contentType, "text/plain");
    await storage.delete("test.txt");
    assert.equal(await storage.get("test.txt"), null);
  });
});

describe("Phase 0 Hono routes", () => {
  it("GET /health returns 200 with metadata", async () => {
    const app = createApp();
    const res = await app.request("/health", {}, { APP_ENV: "development" } as never);
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; service: string; environment: string };
    assert.equal(json.ok, true);
    assert.equal(json.service, "ddr-api");
    assert.equal(json.environment, "development");
  });

  it("GET /api/v1/meta/adapters returns 200 in dev and 404 in production", async () => {
    const app = createApp();
    const devRes = await app.request("/api/v1/meta/adapters", {}, { APP_ENV: "development" } as never);
    assert.equal(devRes.status, 200);
    const devJson = (await devRes.json()) as { adapters: { sms: string } };
    assert.equal(devJson.adapters.sms, "dev_simulator");

    const prodRes = await app.request(
      "/api/v1/meta/adapters",
      {},
      {
        APP_ENV: "production",
        NODE_ENV: "production",
        STORAGE_PROVIDER: "r2",
        CACHE_PROVIDER: "upstash",
        RATE_LIMIT_PROVIDER: "upstash",
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "placeholder",
        OTP_PROVIDER: "dlt_sms",
        EMAIL_PROVIDER: "resend",
        EMAIL_API_KEY: "placeholder-resend-key",
        EMAIL_FROM: "noreply@example.invalid",
        PAYMENT_PROVIDER: "unconfigured",
        MEDIA_BUCKET: {},
      } as never,
    );
    assert.equal(prodRes.status, 404);

    // Production with resend missing EMAIL_API_KEY / EMAIL_FROM must fail closed (500, never silent fallback)
    const missingEmailRes = await app.request(
      "/api/v1/meta/adapters",
      {},
      {
        APP_ENV: "production",
        NODE_ENV: "production",
        STORAGE_PROVIDER: "r2",
        CACHE_PROVIDER: "upstash",
        RATE_LIMIT_PROVIDER: "upstash",
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "placeholder",
        OTP_PROVIDER: "dlt_sms",
        EMAIL_PROVIDER: "resend",
        PAYMENT_PROVIDER: "unconfigured",
        MEDIA_BUCKET: {},
      } as never,
    );
    assert.equal(missingEmailRes.status, 500);
  });
});
