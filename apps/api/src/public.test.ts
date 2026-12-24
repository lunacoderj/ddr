import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { createDrizzlePublicRepository } from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");
const seedPath = path.resolve(__dirname, "../../../packages/db/seeds/0001_verified_colleges.sql");

async function createTestPglite() {
  const client = new PGlite();
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    const chunks = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const chunk of chunks) {
      await client.exec(chunk);
    }
  }
  const seedSql = await readFile(seedPath, "utf8");
  await client.exec(seedSql);
  const db = drizzle(client, { schema });
  return { client, repo: createDrizzlePublicRepository(db) };
}

const DEV_ENV = {
  APP_ENV: "development",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000,http://localhost:8081",
} as never;

describe("Phase 4 API without configured database (honest 503 behavior)", () => {
  it("GET /api/v1/health reports degraded + database=unconfigured", async () => {
    const app = createApp();
    const res = await app.request("/api/v1/health", {}, DEV_ENV);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("x-request-id"));
    const json = (await res.json()) as {
      ok: boolean;
      data: { status: string; database: string };
      requestId: string;
    };
    assert.equal(json.ok, true);
    assert.equal(json.data.status, "degraded");
    assert.equal(json.data.database, "unconfigured");
    assert.equal(json.requestId, res.headers.get("x-request-id"));
  });

  it("public read and enquiry routes return 503 DATABASE_UNAVAILABLE (no fake data/persistence)", async () => {
    const app = createApp();
    for (const url of [
      "/api/v1/public/colleges",
      "/api/v1/public/courses",
      "/api/v1/public/notices",
      "/api/v1/public/events",
      "/api/v1/public/faculty",
    ]) {
      const res = await app.request(url, {}, DEV_ENV);
      assert.equal(res.status, 503, `Expected 503 for ${url}`);
      const json = (await res.json()) as { ok: false; error: { code: string } };
      assert.equal(json.ok, false);
      assert.equal(json.error.code, "DATABASE_UNAVAILABLE");
    }

    const enqRes = await app.request(
      "/api/v1/public/enquiries",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Test Applicant",
          phone: "9876543210",
          collegeSlug: "nursing",
          consentAccepted: true,
        }),
      },
      DEV_ENV,
    );
    assert.equal(enqRes.status, 503);
    const enqJson = (await enqRes.json()) as { ok: false; error: { code: string } };
    assert.equal(enqJson.error.code, "DATABASE_UNAVAILABLE");
  });
});

describe("Phase 4 API with real PostgreSQL repository (PGlite)", () => {
  it("serves verified colleges, filters published content, hides private faculty fields, and handles errors/CORS", async () => {
    const { client, repo } = await createTestPglite();
    try {
      const nursingId = (
        await client.query<{ id: string }>(
          "SELECT id FROM public.colleges WHERE slug = 'nursing'",
        )
      ).rows[0]!.id;

      // Seed one published and one draft notice, one published and one hidden faculty, one event + achievement
      await client.query(
        `INSERT INTO public.notices (college_id, title, category, summary, is_published, published_at)
         VALUES ($1, 'Published Admission Notice', 'admissions', 'Open now', true, now()),
                ($1, 'Draft Internal Notice', 'internal', 'Secret', false, now()),
                ($1, 'Expired Notice', 'general', 'Old', true, now() - interval '10 days')`,
        [nursingId],
      );
      await client.query(
        `UPDATE public.notices SET expires_at = now() - interval '1 day' WHERE title = 'Expired Notice'`,
      );
      await client.query(
        `INSERT INTO public.events (college_id, title, summary, event_date, is_published)
         VALUES ($1, 'Annual Lamp Lighting', 'Event summary', '2026-09-12', true)`,
        [nursingId],
      );
      await client.query(
        `INSERT INTO public.achievements (college_id, title, summary, achieved_on, is_published)
         VALUES ($1, 'University Rank Notice', 'Achievement summary', '2026-10-01', true)`,
        [nursingId],
      );
      await client.query(
        `INSERT INTO public.faculty_profiles (college_id, employee_code, full_name, designation, is_active, is_public_listed)
         VALUES ($1, 'SECRET-EMP-01', 'Dr. Test Public', 'Professor', true, true),
                ($1, 'SECRET-EMP-02', 'Hidden Staff', 'Lecturer', true, false)`,
        [nursingId],
      );

      const app = createApp({ repository: repo });

      // Health connected
      const healthRes = await app.request("/api/v1/health", {}, DEV_ENV);
      assert.equal(healthRes.status, 200);
      const healthJson = (await healthRes.json()) as { data: { status: string; database: string } };
      assert.equal(healthJson.data.status, "ok");
      assert.equal(healthJson.data.database, "connected");

      // Colleges + CORS + custom X-Request-Id propagation
      const collegesRes = await app.request(
        "/api/v1/public/colleges",
        {
          headers: {
            Origin: "http://localhost:8081",
            "X-Request-Id": "custom-req-12345",
          },
        },
        DEV_ENV,
      );
      assert.equal(collegesRes.status, 200);
      assert.equal(collegesRes.headers.get("access-control-allow-origin"), "http://localhost:8081");
      assert.equal(collegesRes.headers.get("x-request-id"), "custom-req-12345");
      const collegesJson = (await collegesRes.json()) as { data: Array<{ slug: string }> };
      assert.equal(collegesJson.data.length, 3);

      // Single college + invalid slug
      assert.equal((await app.request("/api/v1/public/colleges/nursing", {}, DEV_ENV)).status, 200);
      assert.equal((await app.request("/api/v1/public/colleges/unknown", {}, DEV_ENV)).status, 400);

      // Courses empty honestly
      const coursesRes = await app.request("/api/v1/public/courses?page=1&limit=10", {}, DEV_ENV);
      assert.equal(coursesRes.status, 200);
      const coursesJson = (await coursesRes.json()) as {
        data: unknown[];
        meta: { total: number; hasMore: boolean };
      };
      assert.equal(coursesJson.data.length, 0);
      assert.equal(coursesJson.meta.total, 0);
      assert.equal(coursesJson.meta.hasMore, false);

      // Notices exclude drafts and expired notices
      const noticesRes = await app.request("/api/v1/public/notices?collegeSlug=nursing", {}, DEV_ENV);
      assert.equal(noticesRes.status, 200);
      const noticesJson = (await noticesRes.json()) as { data: Array<{ title: string }> };
      assert.deepEqual(
        noticesJson.data.map((n) => n.title),
        ["Published Admission Notice"],
      );

      // Events + Achievements kind filter
      const allEventsRes = await app.request("/api/v1/public/events", {}, DEV_ENV);
      assert.equal(((await allEventsRes.json()) as { data: unknown[] }).data.length, 2);
      const achOnlyRes = await app.request("/api/v1/public/events?kind=achievement", {}, DEV_ENV);
      const achJson = (await achOnlyRes.json()) as { data: Array<{ kind: string }> };
      assert.equal(achJson.data.length, 1);
      assert.equal(achJson.data[0]?.kind, "achievement");

      // Faculty privacy (no employee_code/user_id/hidden staff)
      const facRes = await app.request("/api/v1/public/faculty", {}, DEV_ENV);
      const facJson = (await facRes.json()) as { data: Array<Record<string, unknown>> };
      assert.equal(facJson.data.length, 1);
      assert.equal(facJson.data[0]?.fullName, "Dr. Test Public");
      assert.ok(!("employeeCode" in facJson.data[0]!));
      assert.ok(!("userId" in facJson.data[0]!));
      assert.ok(!JSON.stringify(facJson).includes("SECRET-EMP-01"));

      // Invalid query params return 400
      assert.equal((await app.request("/api/v1/public/courses?limit=500", {}, DEV_ENV)).status, 400);
      assert.equal((await app.request("/api/v1/public/does-not-exist", {}, DEV_ENV)).status, 404);
    } finally {
      await client.close();
    }
  });

  it("validates, persists (with audit log), and rate-limits POST /api/v1/public/enquiries", async () => {
    const { client, repo } = await createTestPglite();
    try {
      const app = createApp({ repository: repo });

      // Invalid JSON
      const badJsonRes = await app.request(
        "/api/v1/public/enquiries",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
          body: "{not-json",
        },
        DEV_ENV,
      );
      assert.equal(badJsonRes.status, 400);

      // Missing consent
      const noConsentRes = await app.request(
        "/api/v1/public/enquiries",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
          body: JSON.stringify({
            fullName: "Asha",
            phone: "9876543210",
            collegeSlug: "paramedical",
            consentAccepted: false,
          }),
        },
        DEV_ENV,
      );
      assert.equal(noConsentRes.status, 400);
      const noConsentJson = (await noConsentRes.json()) as {
        error: { code: string; fieldErrors?: Record<string, string> };
      };
      assert.equal(noConsentJson.error.code, "VALIDATION_ERROR");
      assert.ok(noConsentJson.error.fieldErrors?.consentAccepted);

      // Submit valid enquiry (request #3 for IP)
      const okRes = await app.request(
        "/api/v1/public/enquiries",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "CF-Connecting-IP": "203.0.113.10",
            "X-Request-Id": "enq-req-0001",
          },
          body: JSON.stringify({
            fullName: "Priya Sharma",
            phone: "9876543210",
            email: "priya@example.com",
            collegeSlug: "physiotherapy",
            qualification: "10+2 Science",
            consentAccepted: true,
            source: "mobile",
          }),
        },
        DEV_ENV,
      );
      assert.equal(okRes.status, 201);
      const okJson = (await okRes.json()) as {
        ok: true;
        data: { id: string; referenceCode: string; status: string; persisted: true };
      };
      assert.equal(okJson.data.persisted, true);
      assert.equal(okJson.data.status, "new");
      assert.match(okJson.data.referenceCode, /^DDR-\d{4}-[0-9A-F]{8}$/);

      // Audit log created atomically without PII leakage
      const auditRes = await client.query<{ action: string; request_id: string; new_state: unknown }>(
        "SELECT action, request_id, new_state FROM public.audit_logs WHERE entity_id = $1",
        [okJson.data.id],
      );
      assert.equal(auditRes.rows.length, 1);
      assert.equal(auditRes.rows[0]?.action, "public.enquiry.created");
      assert.equal(auditRes.rows[0]?.request_id, "enq-req-0001");
      assert.ok(!JSON.stringify(auditRes.rows[0]?.new_state).includes("9876543210"));
      assert.ok(!JSON.stringify(auditRes.rows[0]?.new_state).includes("priya@example.com"));

      // Requests #4 and #5 allowed; #6 rate-limited (429 + Retry-After)
      for (const expected of [201, 201, 429]) {
        const res = await app.request(
          "/api/v1/public/enquiries",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
            body: JSON.stringify({
              fullName: "Rate Check",
              phone: "9876543210",
              collegeSlug: "paramedical",
              consentAccepted: true,
            }),
          },
          DEV_ENV,
        );
        assert.equal(res.status, expected);
        if (expected === 429) {
          assert.ok(res.headers.get("retry-after"));
        }
      }
    } finally {
      await client.close();
    }
  });
});
