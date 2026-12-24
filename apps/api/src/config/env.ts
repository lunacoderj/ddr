import { ServerEnvSchema, type ServerEnv } from "@ddr/contracts";

export interface WorkerBindings extends Record<string, unknown> {
  MEDIA_BUCKET?: R2Bucket;
  HYPERDRIVE?: { connectionString: string };
}

/**
 * Validates raw Worker/runtime bindings against ServerEnvSchema.
 * Fails closed if unsafe development adapters are enabled in production.
 */
export function loadServerEnv(raw: Record<string, unknown>): ServerEnv {
  const stringEnv: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      stringEnv[key] = value;
    }
  }
  const parsed = ServerEnvSchema.safeParse(stringEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${details}`);
  }
  return parsed.data;
}
