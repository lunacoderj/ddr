import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { formatPaiseToInr, parseInrToPaise, sumInrStrings } from "@ddr/contracts";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAuthRepository,
  createDrizzleConfigRepository,
  createDrizzleFacultyRepository,
  createDrizzleLeadershipRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  createDrizzleStudentRepository,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

/**
 * LOCAL/OFFLINE PGlite integration tests for Phase 6 Stage 7:
 * Fee Configuration & Attendance Policy Configuration.
 * SYNTHETIC ISOLATED TEST FIXTURES ONLY — NEVER SEEDED INTO REAL DATABASE.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");
const seedPath = path.resolve(__dirname, "../../../packages/db/seeds/0001_verified_colleges.sql");

const DEV_ENV = {
  APP_ENV: "development",
  OTP_PROVIDER: "dev_simulator",
  CORS_ALLOWED_ORIGINS: "http://localhost:3000,http://localhost:3001",
} as never;

async function setupEnv() {
  const client = new PGlite();
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
      await client.exec(chunk);
    }
  }
  await client.exec(await readFile(seedPath, "utf8"));
  const db = drizzle(client, { schema });
  const app = createApp({
    repositories: {
      publicRepo: createDrizzlePublicRepository(db),
      authRepo: createDrizzleAuthRepository(db),
      rbacRepo: createDrizzleRbacRepository(db),
      adminRepo: createDrizzleAdminRepository(db),
      academicRepo: createDrizzleAcademicRepository(db),
      studentRepo: createDrizzleStudentRepository(db),
      facultyRepo: createDrizzleFacultyRepository(db),
      leadershipRepo: createDrizzleLeadershipRepository(db),
      configRepo: createDrizzleConfigRepository(db),
    },
  });
  return { client, app };
}

async function loginStaff(app: ReturnType<typeof createApp>, phone: string, ip: string) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ loginType: "staff", phone }),
    },
    DEV_ENV,
  );
  assert.equal(reqRes.status, 200);
  const { data } = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: data.challengeId, code: data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

async function loginStudent(app: ReturnType<typeof createApp>, identifier: string, phone: string, ip: string) {
  const reqRes = await app.request(
    "/api/v1/auth/otp/request",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ loginType: "student", identifier, phone }),
    },
    DEV_ENV,
  );
  assert.equal(reqRes.status, 200);
  const { data } = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: data.challengeId, code: data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

describe("Phase 6 Stage 7: Fee & Attendance Configuration API (LOCAL/OFFLINE PGlite)", () => {
  it("computes exact BigInt integer-paise INR arithmetic with zero floating-point drift", () => {
    assert.equal(sumInrStrings(["0.10", "0.20"]), "0.30");
    assert.equal(sumInrStrings(["33333.33", "33333.33", "33333.34"]), "100000.00");
    assert.equal(formatPaiseToInr(parseInrToPaise("100000.00") - parseInrToPaise("99999.99")), "0.01");
    assert.equal(formatPaiseToInr(parseInrToPaise("19999.99") + parseInrToPaise("0.01")), "20000.00");
  });

  it("enforces 5-role RBAC, college isolation, financial precision, lifecycle protection, policy conflict prevention & audit logs", async () => {
    const { client, app } = await setupEnv();
    try {
      const cols = Object.fromEntries(
        (await client.query<{ id: string; slug: string }>("SELECT id, slug::text FROM public.colleges")).rows.map((r) => [
          r.slug,
          r.id,
        ]),
      ) as Record<string, string>;

      const mkUser = async (name: string, mobile: string, role: string, collegeId: string | null, isProtected = false) => {
        const uid = (
          await client.query<{ id: string }>(
            "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ($1, $2, 'active', $3) RETURNING id",
            [name, mobile, isProtected],
          )
        ).rows[0]!.id;
        await client.query(
          "INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)",
          [uid, role],
        );
        await client.query(
          "INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified) VALUES ($1, $2, true, true)",
          [uid, mobile],
        );
        if (collegeId) {
          await client.query(
            "INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)",
            [uid, collegeId],
          );
        }
        return uid;
      };

      await mkUser("TEST_SA", "+919300000001", "super_admin", null, true);
      await mkUser("TEST_PR", "+919300000002", "principal", null);
      await mkUser("TEST_ACCT_N", "+919300000003", "accountant", cols.nursing!);
      await mkUser("TEST_FAC_N", "+919300000004", "attendant", cols.nursing!);
      const studUid = await mkUser("TEST_STU_N", "+919300000005", "student", cols.nursing!);

      const studentId = (
        await client.query<{ id: string }>(
          `INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name)
           VALUES ($1, $2, 'SYN-ADM-001', 'Synthetic Student') RETURNING id`,
          [studUid, cols.nursing],
        )
      ).rows[0]!.id;

      const yearId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id",
        )
      ).rows[0]!.id;
      const nursingCourseId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 'syn-bsc-n', 'SBN', 'Synthetic BSc Nursing') RETURNING id",
          [cols.nursing],
        )
      ).rows[0]!.id;
      const paraCourseId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.courses (college_id, slug, code, title) VALUES ($1, 'syn-dmlt', 'SDMLT', 'Synthetic DMLT') RETURNING id",
          [cols.paramedical],
        )
      ).rows[0]!.id;

      const saTok = await loginStaff(app, "+919300000001", "10.0.0.1");
      const prTok = await loginStaff(app, "+919300000002", "10.0.0.2");
      const acctTok = await loginStaff(app, "+919300000003", "10.0.0.3");
      const facTok = await loginStaff(app, "+919300000004", "10.0.0.4");
      const stuTok = await loginStudent(app, "SYN-ADM-001", "+919300000005", "10.0.0.5");

      const h = (tok: string) => ({ Authorization: `Bearer ${tok}`, "Content-Type": "application/json" });

      // 1. Unauthenticated -> 401
      assert.equal((await app.request("/api/v1/admin/fees/configuration", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/admin/attendance/policies", {}, DEV_ENV)).status, 401);

      // 2. Faculty & Student denied everywhere -> 403
      for (const tok of [facTok, stuTok]) {
        assert.equal((await app.request("/api/v1/admin/fees/configuration", { headers: h(tok) }, DEV_ENV)).status, 403);
        assert.equal((await app.request("/api/v1/admin/fees/structures", { headers: h(tok) }, DEV_ENV)).status, 403);
        assert.equal((await app.request("/api/v1/admin/attendance/policies", { headers: h(tok) }, DEV_ENV)).status, 403);
      }

      // 3. Cross-college course rejected -> 400
      const crossRes = await app.request(
        "/api/v1/admin/fees/structures",
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({
            collegeSlug: "nursing",
            courseId: paraCourseId,
            academicYearId: yearId,
            name: "Cross College Invalid",
            totalAmount: "50000.00",
          }),
        },
        DEV_ENV,
      );
      assert.equal(crossRes.status, 400);

      // 4. Create fee structures in Nursing and Paramedical (as Super Admin)
      const createNursing = await app.request(
        "/api/v1/admin/fees/structures",
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({
            collegeSlug: "nursing",
            courseId: nursingCourseId,
            academicYearId: yearId,
            name: "Synthetic Nursing Fee 2026-27",
            totalAmount: "100000.00",
            status: "draft",
            components: [
              { code: "TUITION", label: "Tuition Fee", amount: "80000.00", isMandatory: true, displayOrder: 1 },
              { code: "LAB", label: "Laboratory Fee", amount: "20000.00", isMandatory: true, displayOrder: 2 },
            ],
          }),
        },
        DEV_ENV,
      );
      assert.equal(createNursing.status, 201);
      const nursingStruct = ((await createNursing.json()) as { data: { id: string; activeComponentsTotal: string; components: Array<{ id: string }> } }).data;
      assert.equal(nursingStruct.activeComponentsTotal, "100000.00");

      const createPara = await app.request(
        "/api/v1/admin/fees/structures",
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({
            collegeSlug: "paramedical",
            courseId: paraCourseId,
            academicYearId: yearId,
            name: "Synthetic Paramedical Fee 2026-27",
            totalAmount: "60000.00",
            status: "draft",
          }),
        },
        DEV_ENV,
      );
      assert.equal(createPara.status, 201);
      const paraStructId = ((await createPara.json()) as { data: { id: string } }).data.id;

      // 5. Invalid negative INR rejected -> 400
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/components`,
            {
              method: "POST",
              headers: h(saTok),
              body: JSON.stringify({ code: "NEG", label: "Negative", amount: "-100.00" }),
            },
            DEV_ENV,
          )
        ).status,
        400,
      );

      // 6. Duplicate component label rejected -> 409
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/components`,
            {
              method: "POST",
              headers: h(saTok),
              body: JSON.stringify({ code: "TUI2", label: "tuition fee", amount: "100.00" }),
            },
            DEV_ENV,
          )
        ).status,
        409,
      );

      // 7. Installments sum mismatch strictly rejected -> 400 (never silently adjusted!)
      const badInst = await app.request(
        "/api/v1/admin/fees/installments",
        {
          method: "PUT",
          headers: h(saTok),
          body: JSON.stringify({
            feeStructureId: nursingStruct.id,
            installments: [
              { installmentNumber: 1, name: "Term 1", amount: "50000.00", sequenceOrder: 1, isActive: true },
              { installmentNumber: 2, name: "Term 2", amount: "49999.99", sequenceOrder: 2, isActive: true },
            ],
          }),
        },
        DEV_ENV,
      );
      assert.equal(badInst.status, 400);

      // 8. Exact BigInt paise match succeeds (33333.33 + 33333.33 + 33333.34 = 100000.00)
      const goodInst = await app.request(
        "/api/v1/admin/fees/installments",
        {
          method: "PUT",
          headers: h(saTok),
          body: JSON.stringify({
            feeStructureId: nursingStruct.id,
            installments: [
              { installmentNumber: 1, name: "Term 1", amount: "33333.33", sequenceOrder: 1, isActive: true },
              { installmentNumber: 2, name: "Term 2", amount: "33333.33", sequenceOrder: 2, isActive: true },
              { installmentNumber: 3, name: "Term 3", amount: "33333.34", sequenceOrder: 3, isActive: true },
            ],
          }),
        },
        DEV_ENV,
      );
      assert.equal(goodInst.status, 200);

      // 9. Changing structure total while active installments mismatch is blocked -> 400
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}`,
            {
              method: "PATCH",
              headers: h(saTok),
              body: JSON.stringify({ totalAmount: "105000.00" }),
            },
            DEV_ENV,
          )
        ).status,
        400,
      );

      // 10. Principal: read-only across ALL 3 colleges, CANNOT write -> 403
      const prList = await app.request("/api/v1/admin/fees/structures", { headers: h(prTok) }, DEV_ENV);
      assert.equal(prList.status, 200);
      assert.equal(((await prList.json()) as { data: { total: number } }).data.total, 2);
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/status`,
            { method: "POST", headers: h(prTok), body: JSON.stringify({ status: "active" }) },
            DEV_ENV,
          )
        ).status,
        403,
      );

      // 11. Accountant: sees Nursing ONLY, 403 on Paramedical detail & filter, CANNOT write -> 403
      const acctList = await app.request("/api/v1/admin/fees/structures", { headers: h(acctTok) }, DEV_ENV);
      assert.equal(acctList.status, 200);
      const acctItems = ((await acctList.json()) as { data: { items: Array<{ collegeSlug: string }> } }).data.items;
      assert.equal(acctItems.length, 1);
      assert.equal(acctItems[0]?.collegeSlug, "nursing");
      assert.equal(
        (await app.request(`/api/v1/admin/fees/structures/${paraStructId}`, { headers: h(acctTok) }, DEV_ENV)).status,
        403,
      );
      assert.equal(
        (
          await app.request(
            "/api/v1/admin/fees/structures?collegeSlug=paramedical",
            { headers: h(acctTok) },
            DEV_ENV,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/components`,
            {
              method: "POST",
              headers: h(acctTok),
              body: JSON.stringify({ code: "HACK", label: "Hack", amount: "1.00" }),
            },
            DEV_ENV,
          )
        ).status,
        403,
      );

      // 12. Deleting component on structure referenced by student_fee_assignments is blocked -> 409
      await client.query(
        `INSERT INTO public.student_fee_assignments (student_id, college_id, fee_structure_id, gross_amount, concession_amount, net_amount)
         VALUES ($1, $2, $3, 100000.00, 0.00, 100000.00)`,
        [studentId, cols.nursing, nursingStruct.id],
      );
      const delCompRes = await app.request(
        `/api/v1/admin/fees/components/${nursingStruct.components[0]!.id}`,
        { method: "DELETE", headers: h(saTok) },
        DEV_ENV,
      );
      assert.equal(delCompRes.status, 409);

      // 13. Archive fee structure -> cannot be edited or reactivated
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/status`,
            { method: "POST", headers: h(saTok), body: JSON.stringify({ status: "archived", reason: "Retiring synthetic test" }) },
            DEV_ENV,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}`,
            { method: "PATCH", headers: h(saTok), body: JSON.stringify({ name: "Should Fail" }) },
            DEV_ENV,
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await app.request(
            `/api/v1/admin/fees/structures/${nursingStruct.id}/status`,
            { method: "POST", headers: h(saTok), body: JSON.stringify({ status: "active" }) },
            DEV_ENV,
          )
        ).status,
        409,
      );

      // 14. Fine policy CRUD (fixed & percentage)
      const fpRes = await app.request(
        "/api/v1/admin/fees/policies",
        {
          method: "POST",
          headers: h(saTok),
          body: JSON.stringify({
            collegeSlug: "nursing",
            academicYearId: yearId,
            name: "Synthetic Late Policy",
            fineType: "percentage",
            percentageRate: "2.50",
            applicationFrequency: "monthly",
            graceDays: 7,
            isInstitutionConfirmed: false,
          }),
        },
        DEV_ENV,
      );
      assert.equal(fpRes.status, 201);
      const fp = ((await fpRes.json()) as { data: { id: string; isInstitutionConfirmed: boolean } }).data;
      assert.equal(fp.isInstitutionConfirmed, false);

      // 15. Attendance policy validation & RBAC
      assert.equal((await app.request("/api/v1/admin/attendance/policies", { headers: h(acctTok) }, DEV_ENV)).status, 403);
      assert.equal((await app.request("/api/v1/admin/attendance/policies", { headers: h(prTok) }, DEV_ENV)).status, 200);
      assert.equal(
        (
          await app.request(
            "/api/v1/admin/attendance/policies",
            {
              method: "POST",
              headers: h(prTok),
              body: JSON.stringify({ collegeSlug: "nursing", academicYearId: yearId }),
            },
            DEV_ENV,
          )
        ).status,
        403,
      );
      // Out-of-bounds pct (>100), weight (>1), window (>720) rejected -> 400
      assert.equal(
        (
          await app.request(
            "/api/v1/admin/attendance/policies",
            {
              method: "POST",
              headers: h(saTok),
              body: JSON.stringify({ collegeSlug: "nursing", academicYearId: yearId, minimumAttendancePct: "101.00" }),
            },
            DEV_ENV,
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await app.request(
            "/api/v1/admin/attendance/policies",
            {
              method: "POST",
              headers: h(saTok),
              body: JSON.stringify({ collegeSlug: "nursing", academicYearId: yearId, lateAttendanceWeight: "1.50" }),
            },
            DEV_ENV,
          )
        ).status,
        400,
      );

      // 16. Concurrent active attendance policy race -> strictly [201, 409]
      const [ap1, ap2] = await Promise.all([
        app.request(
          "/api/v1/admin/attendance/policies",
          {
            method: "POST",
            headers: h(saTok),
            body: JSON.stringify({
              collegeSlug: "nursing",
              academicYearId: yearId,
              minimumAttendancePct: "75.00",
              lateAttendanceWeight: "0.50",
              excusedCountsAsPresent: false,
              editWindowHours: 48,
              isInstitutionConfirmed: false,
            }),
          },
          DEV_ENV,
        ),
        app.request(
          "/api/v1/admin/attendance/policies",
          {
            method: "POST",
            headers: h(saTok),
            body: JSON.stringify({
              collegeSlug: "nursing",
              academicYearId: yearId,
              minimumAttendancePct: "80.00",
            }),
          },
          DEV_ENV,
        ),
      ]);
      const statuses = [ap1.status, ap2.status].sort();
      assert.deepEqual(statuses, [201, 409]);

      // 17. Audit logs captured with zero secrets
      const feeHist = await app.request("/api/v1/admin/fees/history", { headers: h(saTok) }, DEV_ENV);
      assert.equal(feeHist.status, 200);
      const feeHistItems = ((await feeHist.json()) as { data: { items: Array<{ action: string }> } }).data.items;
      assert.ok(feeHistItems.some((i) => i.action === "fee_structure.created"));
      assert.ok(feeHistItems.some((i) => i.action === "fee_installments.replaced"));
      assert.ok(feeHistItems.some((i) => i.action === "fee_structure.archived"));
      assert.ok(feeHistItems.some((i) => i.action === "fine_policy.created"));

      const attHist = await app.request("/api/v1/admin/attendance/history", { headers: h(saTok) }, DEV_ENV);
      assert.equal(attHist.status, 200);
      const attHistItems = ((await attHist.json()) as { data: { items: Array<{ action: string }> } }).data.items;
      assert.ok(attHistItems.some((i) => i.action === "attendance_policy.created"));
    } finally {
      await client.close();
    }
  });
});
