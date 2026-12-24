import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.ts";

export type DdrDatabase = NodePgDatabase<typeof schema>;

export interface DdrDbHandle {
  db: DdrDatabase;
  pool: pg.Pool;
  close: () => Promise<void>;
}

/**
 * Creates a Drizzle ORM PostgreSQL handle using node-postgres (`pg`).
 * Matches Cloudflare Workers + Hyperdrive official recommendation.
 * Keep `max` conservative (default 5) for Worker / serverless poolers.
 */
export function createDb(databaseUrl: string, options?: { maxConnections?: number }): DdrDbHandle {
  if (!databaseUrl || !databaseUrl.trim()) {
    throw new Error("DATABASE_URL is required to initialize the database client.");
  }

  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: options?.maxConnections ?? 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });

  const db = drizzle(pool, { schema });

  return {
    db,
    pool,
    close: () => pool.end(),
  };
}
