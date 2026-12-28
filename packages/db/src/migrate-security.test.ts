import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  MIGRATION_TRACKING_SECURITY_SQL,
  MIGRATION_TRACKING_TABLE_SQL,
} from "../scripts/migrate.ts";

describe("Migration tracking table security hardening", () => {
  it("enables RLS and revokes anon/authenticated access idempotently while preserving owner access", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        END $$;
      `);

      // Simulate pre-existing migration tracking table with overly broad grants
      await db.exec(MIGRATION_TRACKING_TABLE_SQL);
      await db.exec("GRANT ALL ON TABLE public.__ddr_schema_migrations TO anon, authenticated;");
      await db.exec("INSERT INTO public.__ddr_schema_migrations (filename) VALUES ('0000_init.sql');");

      // Apply security hardening twice to verify idempotency
      await db.exec(MIGRATION_TRACKING_SECURITY_SQL);
      await db.exec(MIGRATION_TRACKING_SECURITY_SQL);

      const rlsRes = await db.query<{ relrowsecurity: boolean }>(`
        SELECT relrowsecurity
        FROM pg_class
        WHERE relnamespace = 'public'::regnamespace
          AND relname = '__ddr_schema_migrations'
      `);
      assert.equal(rlsRes.rows[0]?.relrowsecurity, true);

      for (const role of ["anon", "authenticated"]) {
        for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
          const privRes = await db.query<{ allowed: boolean }>(
            `SELECT has_table_privilege($1, 'public.__ddr_schema_migrations', $2) AS allowed`,
            [role, priv],
          );
          assert.equal(
            privRes.rows[0]?.allowed,
            false,
            `Expected ${role} NOT to have ${priv} on public.__ddr_schema_migrations`,
          );
        }
      }

      // Direct migration CLI owner role retains full read/write access
      const rows = await db.query<{ filename: string }>(
        "SELECT filename FROM public.__ddr_schema_migrations ORDER BY filename ASC",
      );
      assert.deepEqual(rows.rows.map((r) => r.filename), ["0000_init.sql"]);
      await db.exec("INSERT INTO public.__ddr_schema_migrations (filename) VALUES ('0001_next.sql');");
    } finally {
      await db.close();
    }
  });
});
