import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAuthRepository,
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
 * LOCAL/OFFLINE PGlite tests for Phase 6 Stage 6 Principal & Accountant Management
 * and Workstation Security Lifecycle.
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
    },
  });
  return { client, app };
}

async function loginStaff(
  app: ReturnType<typeof createApp>,
  phone: string,
  ip: string,
  extra?: { workstationToken?: string },
) {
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
      body: JSON.stringify({
        challengeId: data.challengeId,
        code: data.devPreviewCode,
        ...(extra?.workstationToken ? { workstationToken: extra.workstationToken } : {}),
      }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return ((await verRes.json()) as { data: { accessToken: string } }).data.accessToken;
}

describe("Phase 6 Stage 6 Principal & Accountant Management (LOCAL/OFFLINE PGlite)", () => {
  it("enforces single active Principal group-wide, 1 active Accountant per college, explicit replacement, Super Admin protection, workstation approval/revocation, and RBAC", async () => {
    const { client, app } = await setupEnv();
    try {
      const saUserId = (
        await client.query<{ id: string }>(
          "INSERT INTO public.user_profiles (full_name, primary_mobile, account_status, is_protected_super_admin) VALUES ('TEST_SA', '+919900000010', 'active', true) RETURNING id",
        )
      ).rows[0]!.id;
      await client.query(
        "INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'super_admin'::public.user_role, true)",
        [saUserId],
      );

      // Unauthenticated -> 401
      assert.equal((await app.request("/api/v1/admin/leadership/principal", {}, DEV_ENV)).status, 401);
      assert.equal((await app.request("/api/v1/admin/leadership/accountants", {}, DEV_ENV)).status, 401);

      const sa = await loginStaff(app, "+919900000010", "10.6.0.1");
      const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${sa}` };
      const post = (url: string, body: unknown) => app.request(url, { method: "POST", headers: authHeaders, body: JSON.stringify(body) }, DEV_ENV);
      const get = (url: string, token = sa) => app.request(url, { headers: { Authorization: `Bearer ${token}` } }, DEV_ENV);

      // ======================= PRINCIPAL =======================
      const emptyPr = ((await (await get("/api/v1/admin/leadership/principal")).json()) as { data: { current: unknown; history: unknown[] } }).data;
      assert.equal(emptyPr.current, null);
      assert.equal(emptyPr.history.length, 0);

      // Concurrent first provisioning -> strictly ONE active Principal!
      const prRace = await Promise.all([
        post("/api/v1/admin/leadership/principal/provision", { fullName: "TEST_PRINCIPAL_A", phone: "9910000001", email: "pa@example.test" }),
        post("/api/v1/admin/leadership/principal/provision", { fullName: "TEST_PRINCIPAL_B", phone: "9910000002", email: "pb@example.test" }),
      ]);
      assert.deepEqual(prRace.map((r) => r.status).sort(), [201, 409]);

      const activePrCnt = (await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM public.user_role_assignments WHERE role = 'principal' AND is_active = true")).rows[0]!.cnt;
      assert.equal(activePrCnt, "1");

      const prOverview = ((await (await get("/api/v1/admin/leadership/principal")).json()) as { data: { current: { userId: string; primaryMobile: string; maskedMobile: string } } }).data;
      const pr1Id = prOverview.current.userId;
      const pr1Phone = prOverview.current.primaryMobile;
      assert.ok(prOverview.current.maskedMobile.includes("••••"));

      // Principal can log in and CANNOT access Super Admin leadership routes (403) or modify Super Admin (403)
      const pr1Tok = await loginStaff(app, pr1Phone, "10.6.0.2");
      assert.equal((await get("/api/v1/admin/leadership/principal", pr1Tok)).status, 403);
      assert.equal((await get("/api/v1/admin/leadership/accountants", pr1Tok)).status, 403);
      assert.equal(
        (await app.request(`/api/v1/admin/users/${saUserId}/status`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr1Tok}` }, body: JSON.stringify({ accountStatus: "deactivated", reason: "unauthorized" }) }, DEV_ENV)).status,
        403,
      );
      assert.equal(
        (await app.request(`/api/v1/admin/users/${saUserId}/sessions/revoke`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${pr1Tok}` }, body: JSON.stringify({ reason: "unauthorized" }) }, DEV_ENV)).status,
        403,
      );
      // Super Admin leadership endpoint itself blocks modifying protected Super Admin
      assert.equal((await post(`/api/v1/admin/leadership/principal/${saUserId}/status`, { status: "deactivated", reason: "blocked" })).status, 403);

      // Principal oversight NOT blocked by accountant workstation check
      assert.equal((await get("/api/v1/fees/college/paramedical/overview", pr1Tok)).status, 200);

      // Second Principal without replaceExisting -> 409
      assert.equal(
        (await post("/api/v1/admin/leadership/principal/provision", { fullName: "TEST_PRINCIPAL_DUP", phone: "9910000003" })).status,
        409,
      );

      // Explicit replacement succeeds, revokes old sessions, retains history & audits both
      const replacePr = await post("/api/v1/admin/leadership/principal/provision", {
        fullName: "TEST_PRINCIPAL_NEW",
        phone: "9910000003",
        replaceExisting: true,
        reason: "TEST tenure transition",
      });
      assert.equal(replacePr.status, 201);
      assert.equal((await get("/api/v1/auth/me", pr1Tok)).status, 401);
      const prAfter = ((await replacePr.json()) as { data: { current: { userId: string }; history: unknown[]; auditHistory: Array<{ action: string }> } }).data;
      assert.notEqual(prAfter.current.userId, pr1Id);
      assert.equal(prAfter.history.length, 2);
      assert.ok(prAfter.auditHistory.some((a) => a.action === "principal.replaced"));
      assert.ok(prAfter.auditHistory.some((a) => a.action === "principal.provisioned"));

      // ======================= ACCOUNTANTS (1 per college) =======================
      const emptySlots = ((await (await get("/api/v1/admin/leadership/accountants")).json()) as { data: Array<{ collegeSlug: string; current: unknown }> }).data;
      assert.equal(emptySlots.length, 3);
      assert.ok(emptySlots.every((s) => s.current === null));

      // Provision 1 active Accountant in EACH of the 3 colleges (all allowed!)
      assert.equal((await post("/api/v1/admin/leadership/accountants/provision", { collegeSlug: "paramedical", fullName: "TEST_ACC_PM", phone: "9920000001" })).status, 201);
      assert.equal((await post("/api/v1/admin/leadership/accountants/provision", { collegeSlug: "nursing", fullName: "TEST_ACC_NS", phone: "9920000002" })).status, 201);
      assert.equal((await post("/api/v1/admin/leadership/accountants/provision", { collegeSlug: "physiotherapy", fullName: "TEST_ACC_PT", phone: "9920000003" })).status, 201);

      // Duplicate active Accountant in same college without replaceExisting -> 409
      assert.equal((await post("/api/v1/admin/leadership/accountants/provision", { collegeSlug: "paramedical", fullName: "TEST_ACC_PM_DUP", phone: "9920000099" })).status, 409);

      const slots = ((await (await get("/api/v1/admin/leadership/accountants")).json()) as {
        data: Array<{ collegeSlug: string; current: { userId: string } }>;
      }).data;
      const pmAccId = slots.find((s) => s.collegeSlug === "paramedical")!.current.userId;

      // ======================= WORKSTATION SECURITY =======================
      // 1. Register pending workstation (NO token issued yet!)
      const wsReg = await post(`/api/v1/admin/leadership/accountants/${pmAccId}/workstations`, {
        collegeSlug: "paramedical",
        label: "TEST Accounts Desk 1",
        fingerprint: "test-desk-fp-0001",
      });
      assert.equal(wsReg.status, 201);
      const wsId = ((await wsReg.json()) as { data: { workstationId: string; status: string } }).data.workstationId;

      // Accountant without verified workstation -> DENIED (403) on fee overview
      const unverifiedTok = await loginStaff(app, "+919920000001", "10.6.0.10");
      assert.equal((await get("/api/v1/fees/college/paramedical/overview", unverifiedTok)).status, 403);
      assert.equal((await get("/api/v1/admin/leadership/accountants", unverifiedTok)).status, 403);

      // 2. Approve workstation -> issues one-time opaque token
      const approveRes = await post(`/api/v1/admin/leadership/accountants/${pmAccId}/workstations/${wsId}/approve`, {});
      assert.equal(approveRes.status, 200);
      const rawToken = ((await approveRes.json()) as { data: { status: string; workstationToken: string } }).data.workstationToken;
      assert.ok(rawToken.length >= 24);

      // Expire OTP cooldown so accountant can re-login WITH approved workstation token
      await client.query("UPDATE public.otp_challenges SET resend_available_at = NOW() - INTERVAL '5 minutes'");
      const verifiedTok = await loginStaff(app, "+919920000001", "10.6.0.11", { workstationToken: rawToken });
      // Assigned college fee overview -> 200; cross-college fee overview -> 403!
      assert.equal((await get("/api/v1/fees/college/paramedical/overview", verifiedTok)).status, 200);
      assert.equal((await get("/api/v1/fees/college/nursing/overview", verifiedTok)).status, 403);

      // 3. Revoke workstation -> terminates bound session immediately & cannot be re-approved!
      const revRes = await post(`/api/v1/admin/leadership/accountants/${pmAccId}/workstations/${wsId}/revoke`, { reason: "TEST hardware retired" });
      assert.equal(revRes.status, 200);
      assert.ok(((await revRes.json()) as { data: { revokedSessions: number } }).data.revokedSessions >= 1);
      assert.equal((await get("/api/v1/auth/me", verifiedTok)).status, 401);
      assert.equal((await post(`/api/v1/admin/leadership/accountants/${pmAccId}/workstations/${wsId}/approve`, {})).status, 409);

      // Re-login presenting a revoked workstation token is rejected outright at OTP verify (403)!
      await client.query("UPDATE public.otp_challenges SET resend_available_at = NOW() - INTERVAL '5 minutes'");
      const revReqRes = await app.request(
        "/api/v1/auth/otp/request",
        { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.6.0.12" }, body: JSON.stringify({ loginType: "staff", phone: "+919920000001" }) },
        DEV_ENV,
      );
      assert.equal(revReqRes.status, 200);
      const revOtp = ((await revReqRes.json()) as { data: { challengeId: string; devPreviewCode: string } }).data;
      const revVerRes = await app.request(
        "/api/v1/auth/otp/verify",
        { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.6.0.12" }, body: JSON.stringify({ challengeId: revOtp.challengeId, code: revOtp.devPreviewCode, workstationToken: rawToken }) },
        DEV_ENV,
      );
      assert.equal(revVerRes.status, 403);

      // Re-login WITHOUT workstation token succeeds for identity, but fee overview stays DENIED (403)!
      await client.query("UPDATE public.otp_challenges SET resend_available_at = NOW() - INTERVAL '5 minutes'");
      const afterRevokeTok = await loginStaff(app, "+919920000001", "10.6.0.13");
      assert.equal((await get("/api/v1/fees/college/paramedical/overview", afterRevokeTok)).status, 403);

      // Explicit Accountant replacement revokes old sessions & workstations and retains history
      const wsReg2 = await post(`/api/v1/admin/leadership/accountants/${pmAccId}/workstations`, {
        collegeSlug: "paramedical",
        label: "TEST Accounts Desk 2",
        fingerprint: "test-desk-fp-0002",
      });
      assert.equal(wsReg2.status, 201);
      const repAcc = await post("/api/v1/admin/leadership/accountants/provision", {
        collegeSlug: "paramedical",
        fullName: "TEST_ACC_PM_NEW",
        phone: "9920000011",
        replaceExisting: true,
        reason: "TEST handover",
      });
      assert.equal(repAcc.status, 201);
      assert.equal((await get("/api/v1/auth/me", afterRevokeTok)).status, 401);
      const pmSlotAfter = ((await repAcc.json()) as {
        data: Array<{ collegeSlug: string; history: unknown[]; workstations: Array<{ status: string }>; auditHistory: Array<{ action: string }> }>;
      }).data.find((s) => s.collegeSlug === "paramedical")!;
      assert.equal(pmSlotAfter.history.length, 2);
      assert.ok(pmSlotAfter.workstations.every((w) => w.status === "revoked"));
      assert.ok(pmSlotAfter.auditHistory.some((a) => a.action === "workstation.approved"));
      assert.ok(pmSlotAfter.auditHistory.some((a) => a.action === "workstation.revoked"));
      assert.ok(pmSlotAfter.auditHistory.some((a) => a.action === "accountant.replaced"));
    } finally {
      await client.close();
    }
  });
});
