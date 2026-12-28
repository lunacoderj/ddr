import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../migrations");

export const MIGRATION_TRACKING_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS public.__ddr_schema_migrations (
    filename text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  );
`;

/**
 * Idempotently hardens public.__ddr_schema_migrations so Supabase PostgREST roles
 * (`anon`, `authenticated`) cannot read or mutate applied migration history.
 * Direct CLI connections (table owner / migration role) retain full access.
 */
export const MIGRATION_TRACKING_SECURITY_SQL = `
  ALTER TABLE public.__ddr_schema_migrations ENABLE ROW LEVEL SECURITY;
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      REVOKE ALL ON TABLE public.__ddr_schema_migrations FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      REVOKE ALL ON TABLE public.__ddr_schema_migrations FROM authenticated;
    END IF;
  END $$;
`;

async function main() {
  const url = process.env.DATABASE_DIRECT_URL;
  if (!url || !url.trim()) {
    console.error(
      "ERROR: DATABASE_DIRECT_URL is not set.\n" +
        "Set DATABASE_DIRECT_URL to a direct PostgreSQL / Supabase connection string before running migrations.\n" +
        "Example: DATABASE_DIRECT_URL='postgresql://...' pnpm --filter @ddr/db db:migrate",
    );
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();

  try {
    await client.query(MIGRATION_TRACKING_TABLE_SQL);
    await client.query(MIGRATION_TRACKING_SECURITY_SQL);

    const appliedRes = await client.query<{ filename: string }>(
      "SELECT filename FROM public.__ddr_schema_migrations ORDER BY filename ASC",
    );
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    const entries = await readdir(migrationsDir);
    const sqlFiles = entries.filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();

    let appliedCount = 0;
    for (const file of sqlFiles) {
      if (applied.has(file)) {
        console.log(`SKIP  ${file} (already applied)`);
        continue;
      }

      const fullPath = path.join(migrationsDir, file);
      const sql = await readFile(fullPath, "utf8");
      const statements = sql
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean);

      console.log(`APPLY ${file}...`);
      await client.query("BEGIN");
      try {
        for (const stmt of statements) {
          await client.query(stmt);
        }
        await client.query(
          "INSERT INTO public.__ddr_schema_migrations (filename) VALUES ($1)",
          [file],
        );
        await client.query("COMMIT");
        appliedCount += 1;
        console.log(`OK    ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    console.log(
      appliedCount === 0
        ? "Database is already up to date."
        : `Applied ${appliedCount} migration(s) successfully.`,
    );
  } finally {
    await client.end();
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
