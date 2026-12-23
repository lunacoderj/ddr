import type { StorageProvider, StoredObjectMeta } from "./types.ts";

/**
 * Development-only in-memory storage substitute when Cloudflare R2 binding
 * is not attached yet. Objects are ephemeral and reset on Worker restart.
 */
export class LocalDevStorageProvider implements StorageProvider {
  readonly mode = "local" as const;
  private readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  async put(
    key: string,
    body: ArrayBuffer | Uint8Array,
    contentType: string,
  ): Promise<StoredObjectMeta> {
    const bytes = body instanceof Uint8Array ? new Uint8Array(body) : new Uint8Array(body);
    this.objects.set(key, { body: bytes, contentType });
    return {
      key,
      contentType,
      sizeBytes: bytes.byteLength,
      storageMode: this.mode,
    };
  }

  async get(key: string): Promise<{ body: ArrayBuffer; contentType: string } | null> {
    const found = this.objects.get(key);
    if (!found) return null;
    const copy = new Uint8Array(found.body.byteLength);
    copy.set(found.body);
    return { body: copy.buffer, contentType: found.contentType };
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

/**
 * Cloudflare R2 storage adapter (works on both R2 Free Tier and Paid Tier).
 */
export class R2StorageProvider implements StorageProvider {
  readonly mode = "r2" as const;
  private readonly bucket: R2Bucket;

  constructor(bucket: R2Bucket) {
    this.bucket = bucket;
  }

  async put(
    key: string,
    body: ArrayBuffer | Uint8Array,
    contentType: string,
  ): Promise<StoredObjectMeta> {
    const obj = await this.bucket.put(key, body, {
      httpMetadata: { contentType },
    });
    return {
      key,
      contentType,
      sizeBytes: obj.size,
      storageMode: this.mode,
    };
  }

  async get(key: string): Promise<{ body: ArrayBuffer; contentType: string } | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      body: await obj.arrayBuffer(),
      contentType: obj.httpMetadata?.contentType ?? "application/octet-stream",
    };
  }

  async delete(key: string): Promise<void> {
    await this.bucket.delete(key);
  }
}
