import type { RateLimitProvider, RateLimitResult } from "./types.ts";

interface Bucket {
  count: number;
  resetAtUnixMs: number;
}

/**
 * In-memory fixed-window rate limiter for local development only.
 * Not shared across Workers isolates — use Upstash in staging/production.
 */
export class MemoryRateLimitProvider implements RateLimitProvider {
  readonly mode = "memory" as const;
  private readonly buckets = new Map<string, Bucket>();

  async check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const now = Date.now();
    const windowMs = Math.max(1, windowSeconds) * 1000;
    const existing = this.buckets.get(key);

    if (!existing || now >= existing.resetAtUnixMs) {
      const next: Bucket = { count: 1, resetAtUnixMs: now + windowMs };
      this.buckets.set(key, next);
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        resetAtUnixMs: next.resetAtUnixMs,
      };
    }

    existing.count += 1;
    return {
      allowed: existing.count <= limit,
      remaining: Math.max(0, limit - existing.count),
      resetAtUnixMs: existing.resetAtUnixMs,
    };
  }
}

/**
 * Upstash Redis REST fixed-window rate limiter (Free & Paid tiers).
 */
export class UpstashRateLimitProvider implements RateLimitProvider {
  readonly mode = "upstash" as const;
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    if (!baseUrl || !token) {
      throw new Error("UpstashRateLimitProvider requires Upstash REST credentials.");
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
  }

  async check(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const ttl = Math.max(1, Math.floor(windowSeconds));
    const bucketKey = `rl:${key}`;
    const res = await fetch(`${this.baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", bucketKey],
        ["EXPIRE", bucketKey, ttl, "NX"],
      ]),
    });
    if (!res.ok) {
      throw new Error(`Upstash rate limit request failed (${res.status}).`);
    }
    const results = (await res.json()) as Array<{ result: number }>;
    const count = results[0]?.result ?? 1;
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAtUnixMs: Date.now() + ttl * 1000,
    };
  }
}
