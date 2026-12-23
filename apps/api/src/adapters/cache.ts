import type { CacheProvider } from "./types.ts";

interface MemoryEntry {
  serialized: string;
  expiresAtMs: number;
}

/**
 * In-memory TTL cache for local development / single-isolate testing only.
 * NOT distributed across Cloudflare edge isolates — use Upstash in production.
 */
export class MemoryCacheProvider implements CacheProvider {
  readonly mode = "memory" as const;
  private readonly store = new Map<string, MemoryEntry>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return JSON.parse(entry.serialized) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const expiresAtMs = Date.now() + Math.max(1, ttlSeconds) * 1000;
    this.store.set(key, {
      serialized: JSON.stringify(value),
      expiresAtMs,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

/**
 * Upstash Redis REST cache (works on both Free and Paid tiers and on Workers).
 */
export class UpstashCacheProvider implements CacheProvider {
  readonly mode = "upstash" as const;
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(baseUrl: string, token: string) {
    if (!baseUrl || !token) {
      throw new Error("UpstashCacheProvider requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
  }

  private async cmd<T>(command: unknown[]): Promise<T> {
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) {
      throw new Error(`Upstash cache request failed (${res.status}).`);
    }
    const data = (await res.json()) as { result: T };
    return data.result;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.cmd<string | null>(["GET", key]);
    if (raw === null || raw === undefined) return null;
    return JSON.parse(raw) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.cmd(["SET", key, JSON.stringify(value), "EX", Math.max(1, Math.floor(ttlSeconds))]);
  }

  async del(key: string): Promise<void> {
    await this.cmd(["DEL", key]);
  }
}
