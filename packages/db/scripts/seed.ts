import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedsDir = path.resolve(__dirname, "../seeds");

async function main() {
  const url = process.env.DATABASE_DIRECT_URL;
  if (!url || !url.trim()) {
    console.error(
      "ERROR: DATABASE_DIRECT_URL is not set.\n" +
        "Set DATABASE_DIRECT_URL to a direct PostgreSQL / Supabase connection string before running seeds.\n" +
        "Example: DATABASE_DIRECT_URL='postgresql://...' pnpm --filter @ddr/db db:seed",
    );
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();

  try {
    const entries = await readdir(seedsDir);
    const sqlFiles = entries.filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();

    for (const file of sqlFiles) {
      const sql = await readFile(path.join(seedsDir, file), "utf8");
      console.log(`SEED  ${file}...`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("COMMIT");
        console.log(`OK    ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Seed ${file} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    console.log(`Executed ${sqlFiles.length} idempotent seed file(s).`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
