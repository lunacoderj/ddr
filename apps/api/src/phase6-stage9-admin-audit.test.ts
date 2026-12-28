import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  createDrizzleAdministrationRepository,
  createDrizzleAuthRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  maskEmail,
  maskMobile,
  redactAuditPayload,
} from "@ddr/db";
import * as schema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import { createApp } from "./index.ts";

/**
 * LOCAL/OFFLINE PGlite tests for Phase 6 — Stage 9:
 * Administration and Centralized Audit Integration.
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
    const sqlText = await readFile(path.join(migrationsDir, file), "utf8");
    for (const chunk of sqlText.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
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
      administrationRepo: createDrizzleAdministrationRepository(db),
    },
  });
  return { client, app };
}

async function loginStaff(
  app: ReturnType<typeof createApp>,
  phone: string,
  ip: string,
  opts?: { deviceFingerprint?: string; deviceLabel?: string },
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
  const reqJson = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({
        challengeId: reqJson.data.challengeId,
        code: reqJson.data.devPreviewCode,
        ...(opts?.deviceFingerprint
          ? { deviceFingerprint: opts.deviceFingerprint, deviceLabel: opts.deviceLabel ?? "Test Device", platform: "web" }
          : {}),
      }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return (await verRes.json()) as { data: { accessToken: string; user: { userId: string } } };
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
  const reqJson = (await reqRes.json()) as { data: { challengeId: string; devPreviewCode: string } };
  const verRes = await app.request(
    "/api/v1/auth/otp/verify",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ challengeId: reqJson.data.challengeId, code: reqJson.data.devPreviewCode }),
    },
    DEV_ENV,
  );
  assert.equal(verRes.status, 200);
  return (await verRes.json()) as { data: { accessToken: string; user: { userId: string } } };
}

async function seedSyntheticActors(client: PGlite) {
  const insertUser = async (
    name: string,
    phone: string,
    email: string,
    role: string,
    collegeSlug: string | null,
    protectedSa = false,
  ) => {
    const res = await client.query<{ id: string }>(
      `INSERT INTO public.user_profiles (full_name, email, primary_mobile, account_status, is_protected_super_admin, activated_at)
       VALUES ($1, $2, $3, 'active', $4, now()) RETURNING id`,
      [name, email, phone, protectedSa],
    );
    const userId = res.rows[0]!.id;
    await client.query(
      `INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, $2::public.user_role, true)`,
      [userId, role],
    );
    await client.query(
      `INSERT INTO public.user_mobile_numbers (user_id, mobile_e164, is_primary, is_verified, verified_at) VALUES ($1, $2, true, true, now())`,
      [userId, phone],
    );
    if (collegeSlug) {
      await client.query(
        `INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active)
         SELECT $1, id, true, true FROM public.colleges WHERE slug = $2::public.college_slug`,
        [userId, collegeSlug],
      );
    }
    return userId;
  };

  const superAdmin1 = await insertUser("Synthetic SA One", "+919000000001", "sa1@test.local", "super_admin", null, true);
  const superAdmin2 = await insertUser("Synthetic SA Two", "+919000000002", "sa2@test.local", "super_admin", null, false);
  const principal = await insertUser("Synthetic Principal", "+919000000003", "prin@test.local", "principal", null, false);
  const accountant = await insertUser("Synthetic Accountant", "+919000000004", "acc@test.local", "accountant", "paramedical", false);
  const faculty = await insertUser("Synthetic Attendant", "+919000000005", "fac@test.local", "attendant", "nursing", false);
  const studentUser = await insertUser("Synthetic Student", "+919000000006", "stu@test.local", "student", "nursing", false);

  await client.query(
    `INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name, status)
     SELECT $1, id, 'ADM-S9-001', 'Synthetic Student', 'active' FROM public.colleges WHERE slug = 'nursing'`,
    [studentUser],
  );

  return { superAdmin1, superAdmin2, principal, accountant, faculty, studentUser };
}

describe("Phase 6 — Stage 9: Administration & Centralized Audit Integration", () => {
  it("redacts secrets, tokens, OTPs, hashes, and masks PII recursively", () => {
    assert.equal(maskMobile("+919876543210"), "+91••••••3210");
    assert.equal(maskEmail("alice@ddr.example"), "a•••@ddr.example");

    const redacted = redactAuditPayload({
      password: "super-secret-password",
      otp: "123456",
      accessToken: "tok_abc",
      refresh_token: "ref_xyz",
      workstationToken: "ws_live",
      codeHash: "deadbeef",
      deviceFingerprintHash: "abc123",
      note: "Contact +919876543210 or bob@example.org for details",
      phone: "+919876543211",
      nested: { secret: "top-secret", email: "carol@test.local", safe: "kept" },
    });

    assert.equal(redacted?.password, "[REDACTED]");
    assert.equal(redacted?.otp, "[REDACTED]");
    assert.equal(redacted?.accessToken, "[REDACTED]");
    assert.equal(redacted?.refresh_token, "[REDACTED]");
    assert.equal(redacted?.workstationToken, "[REDACTED]");
    assert.equal(redacted?.codeHash, "[REDACTED]");
    assert.equal(redacted?.deviceFingerprintHash, "[REDACTED]");
    assert.equal(redacted?.phone, "+91••••••3211");
    assert.ok(String(redacted?.note).includes("+91••••••3210"));
    assert.ok(!String(redacted?.note).includes("9876543210"));
    assert.ok(!String(redacted?.note).includes("bob@example.org"));
    const nested = redacted?.nested as Record<string, unknown>;
    assert.equal(nested.secret, "[REDACTED]");
    assert.equal(nested.email, "c•••@test.local");
    assert.equal(nested.safe, "kept");
  });

  it("enforces strict 5-role RBAC, Super Admin protection, audit immutability, redaction, and pagination", async () => {
    const { client, app } = await setupEnv();
    const actors = await seedSyntheticActors(client);

    const sa = await loginStaff(app, "+919000000001", "10.0.9.1", {
      deviceFingerprint: "sa-device-fp-0001",
      deviceLabel: "SA Console",
    });
    const sa2 = await loginStaff(app, "+919000000002", "10.0.9.2");
    const principal = await loginStaff(app, "+919000000003", "10.0.9.3", {
      deviceFingerprint: "principal-device-fp-0001",
      deviceLabel: "Principal Laptop",
    });
    const accountant = await loginStaff(app, "+919000000004", "10.0.9.4");
    const faculty = await loginStaff(app, "+919000000005", "10.0.9.5");
    const student = await loginStudent(app, "ADM-S9-001", "+919000000006", "10.0.9.6");

    const hdr = (token: string) => ({
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    });

    // 1. Unauthenticated -> 401
    assert.equal((await app.request("/api/v1/admin/administration/overview", {}, DEV_ENV)).status, 401);
    assert.equal((await app.request("/api/v1/admin/audit/overview", {}, DEV_ENV)).status, 401);
    assert.equal((await app.request("/api/v1/admin/audit/events", {}, DEV_ENV)).status, 401);

    // 2. Administration endpoints: ONLY super_admin allowed
    for (const deniedToken of [principal.data.accessToken, accountant.data.accessToken, faculty.data.accessToken, student.data.accessToken]) {
      assert.equal(
        (await app.request("/api/v1/admin/administration/overview", { headers: hdr(deniedToken) }, DEV_ENV)).status,
        403,
      );
      assert.equal(
        (await app.request("/api/v1/admin/administration/users", { headers: hdr(deniedToken) }, DEV_ENV)).status,
        403,
      );
      assert.equal(
        (await app.request("/api/v1/admin/administration/colleges/nursing", {
          method: "PATCH",
          headers: hdr(deniedToken),
          body: JSON.stringify({ isPublished: true }),
        }, DEV_ENV)).status,
        403,
      );
    }

    // 3. Audit endpoints: accountant, faculty, student DENIED (403); principal & super_admin READ-ONLY (200)
    for (const deniedToken of [accountant.data.accessToken, faculty.data.accessToken, student.data.accessToken]) {
      assert.equal(
        (await app.request("/api/v1/admin/audit/overview", { headers: hdr(deniedToken) }, DEV_ENV)).status,
        403,
      );
      assert.equal(
        (await app.request("/api/v1/admin/audit/events", { headers: hdr(deniedToken) }, DEV_ENV)).status,
        403,
      );
    }
    assert.equal(
      (await app.request("/api/v1/admin/audit/overview", { headers: hdr(principal.data.accessToken) }, DEV_ENV)).status,
      200,
    );
    assert.equal(
      (await app.request("/api/v1/admin/audit/overview", { headers: hdr(sa.data.accessToken) }, DEV_ENV)).status,
      200,
    );

    // 4. Super Admin overview exposes non-secret runtime posture + honest deferred gaps
    const ovRes = await app.request("/api/v1/admin/administration/overview", { headers: hdr(sa.data.accessToken) }, DEV_ENV);
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as {
      data: {
        users: { total: number; protectedSuperAdmins: number };
        roles: Record<string, number>;
        runtime: { roleModelCount: number; appendOnlyAuditEnabled: boolean; databaseMode: string };
        deferredConfigGaps: Array<{ key: string }>;
      };
    };
    assert.equal(ovJson.data.users.total, 6);
    assert.equal(ovJson.data.users.protectedSuperAdmins, 1);
    assert.equal(ovJson.data.roles.super_admin, 2);
    assert.equal(ovJson.data.runtime.roleModelCount, 5);
    assert.equal(ovJson.data.runtime.appendOnlyAuditEnabled, true);
    assert.ok(ovJson.data.deferredConfigGaps.some((g) => g.key === "system_settings_table"));

    // 5. Super Admin protection: cannot suspend self, protected SA, or peer SA
    assert.equal(
      (await app.request(`/api/v1/admin/administration/users/${actors.superAdmin1}/status`, {
        method: "POST",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ status: "suspended", reason: "Attempt self suspend" }),
      }, DEV_ENV)).status,
      403,
    );
    assert.equal(
      (await app.request(`/api/v1/admin/administration/users/${actors.superAdmin2}/status`, {
        method: "POST",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ status: "suspended", reason: "Attempt peer SA suspend" }),
      }, DEV_ENV)).status,
      403,
    );
    assert.equal(
      (await app.request(`/api/v1/admin/administration/users/${actors.superAdmin1}/status`, {
        method: "POST",
        headers: hdr(sa2.data.accessToken),
        body: JSON.stringify({ status: "deactivated", reason: "Attempt protected SA deactivate" }),
      }, DEV_ENV)).status,
      403,
    );
    assert.equal(
      (await app.request(`/api/v1/admin/administration/users/${actors.superAdmin2}/sessions/revoke`, {
        method: "POST",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ reason: "Attempt peer SA revoke" }),
      }, DEV_ENV)).status,
      403,
    );

    // 6. Suspend & reactivate faculty -> revokes faculty session + logs audit/action/status history
    const suspRes = await app.request(`/api/v1/admin/administration/users/${actors.faculty}/status`, {
      method: "POST",
      headers: hdr(sa.data.accessToken),
      body: JSON.stringify({ status: "suspended", reason: "Temporary verification hold" }),
    }, DEV_ENV);
    assert.equal(suspRes.status, 200);
    const suspData = (await suspRes.json()) as { data: { status: string; revokedSessions: number } };
    assert.equal(suspData.data.status, "suspended");
    assert.equal(suspData.data.revokedSessions, 1);

    // Suspended faculty token is immediately rejected
    assert.equal(
      (await app.request("/api/v1/auth/me", { headers: hdr(faculty.data.accessToken) }, DEV_ENV)).status,
      401,
    );

    // 7. Device approval & revocation (principal device created as pending_approval)
    const devListRes = await app.request("/api/v1/admin/administration/devices?status=pending_approval", {
      headers: hdr(sa.data.accessToken),
    }, DEV_ENV);
    assert.equal(devListRes.status, 200);
    const devList = (await devListRes.json()) as { data: { items: Array<{ id: string; userId: string }> } };
    const prinDevice = devList.data.items.find((d) => d.userId === actors.principal);
    assert.ok(prinDevice, "Principal device should be pending_approval");

    const approveDev = await app.request(`/api/v1/admin/administration/devices/${prinDevice!.id}/status`, {
      method: "POST",
      headers: hdr(sa.data.accessToken),
      body: JSON.stringify({ decision: "approve", reason: "Verified institutional laptop" }),
    }, DEV_ENV);
    assert.equal(approveDev.status, 200);

    // 8. Mobile change request workflow (approve -> complete revokes student sessions & masks phone)
    const mcRes = await client.query<{ id: string }>(
      `INSERT INTO public.mobile_number_change_requests (user_id, old_mobile_e164, new_mobile_e164, status, reason, requested_by_user_id)
       VALUES ($1, '+919000000006', '+919000000099', 'requested', 'SIM replaced', $2) RETURNING id`,
      [actors.studentUser, actors.superAdmin1],
    );
    const mcId = mcRes.rows[0]!.id;

    const mcList = await app.request("/api/v1/admin/administration/mobile-change-requests", { headers: hdr(sa.data.accessToken) }, DEV_ENV);
    const mcListJson = (await mcList.json()) as { data: { items: Array<{ maskedOldMobile: string; maskedNewMobile: string }> } };
    assert.equal(mcListJson.data.items[0]?.maskedOldMobile, "+91••••••0006");
    assert.equal(mcListJson.data.items[0]?.maskedNewMobile, "+91••••••0099");

    assert.equal(
      (await app.request(`/api/v1/admin/administration/mobile-change-requests/${mcId}/process`, {
        method: "POST",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ decision: "approve", reason: "ID verified" }),
      }, DEV_ENV)).status,
      200,
    );
    const mcComplete = await app.request(`/api/v1/admin/administration/mobile-change-requests/${mcId}/process`, {
      method: "POST",
      headers: hdr(sa.data.accessToken),
      body: JSON.stringify({ decision: "complete", reason: "Completed mobile swap" }),
    }, DEV_ENV);
    assert.equal(mcComplete.status, 200);
    const mcCompJson = (await mcComplete.json()) as { data: { revokedSessions: number } };
    assert.equal(mcCompJson.data.revokedSessions, 1);

    // 9. College config validation & cross-college audit isolation
    assert.equal(
      (await app.request("/api/v1/admin/administration/colleges/nursing", {
        method: "PATCH",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ establishedYear: 1500 }),
      }, DEV_ENV)).status,
      400,
    );
    assert.equal(
      (await app.request("/api/v1/admin/administration/colleges/nursing", {
        method: "PATCH",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({}),
      }, DEV_ENV)).status,
      400,
    );
    const colUpd = await app.request("/api/v1/admin/administration/colleges/nursing", {
      method: "PATCH",
      headers: { ...hdr(sa.data.accessToken), "CF-Connecting-IP": "10.0.9.1" },
      body: JSON.stringify({ overview: "Synthetic test overview" }),
    }, DEV_ENV);
    assert.equal(colUpd.status, 200);

    // Invalid college filter rejected (400)
    assert.equal(
      (await app.request("/api/v1/admin/audit/events?collegeSlug=unknown", { headers: hdr(sa.data.accessToken) }, DEV_ENV)).status,
      400,
    );

    // Nursing filter returns nursing config event and NEVER paramedical
    const nursingAudit = await app.request("/api/v1/admin/audit/events?collegeSlug=nursing", {
      headers: hdr(principal.data.accessToken),
    }, DEV_ENV);
    assert.equal(nursingAudit.status, 200);
    const nursingJson = (await nursingAudit.json()) as { data: { items: Array<{ id: string; collegeSlug: string | null }> } };
    assert.ok(nursingJson.data.items.length >= 1);
    assert.ok(nursingJson.data.items.every((e) => e.collegeSlug === "nursing"));

    // 10. Principal sees NO IP/userAgent on event detail; Super Admin sees IP
    const eventId = nursingJson.data.items[0]!.id;
    const prinDetail = (await (await app.request(`/api/v1/admin/audit/events/${eventId}`, {
      headers: hdr(principal.data.accessToken),
    }, DEV_ENV)).json()) as { data: { ipAddress: string | null; userAgent: string | null } };
    assert.equal(prinDetail.data.ipAddress, null);
    assert.equal(prinDetail.data.userAgent, null);

    const saDetail = (await (await app.request(`/api/v1/admin/audit/events/${eventId}`, {
      headers: hdr(sa.data.accessToken),
    }, DEV_ENV)).json()) as { data: { ipAddress: string | null } };
    assert.equal(saDetail.data.ipAddress, "10.0.9.1");

    // 11. Secret redaction inside real DB audit event detail
    const secretEvent = await client.query<{ id: string }>(
      `INSERT INTO public.audit_logs (action, entity_type, new_state, ip_address)
       VALUES ('auth.test.secret_check', 'otp_challenges', $1::jsonb, '10.0.9.99') RETURNING id`,
      [JSON.stringify({ password: "pw", otp: "654321", accessToken: "secret_tok", phone: "+919876543210" })],
    );
    const redRes = await app.request(`/api/v1/admin/audit/events/${secretEvent.rows[0]!.id}`, {
      headers: hdr(sa.data.accessToken),
    }, DEV_ENV);
    const redJson = (await redRes.json()) as { data: { newState: Record<string, unknown> } };
    assert.equal(redJson.data.newState.password, "[REDACTED]");
    assert.equal(redJson.data.newState.otp, "[REDACTED]");
    assert.equal(redJson.data.newState.accessToken, "[REDACTED]");
    assert.equal(redJson.data.newState.phone, "+91••••••3210");

    // 12. Pagination works properly
    const page1 = (await (await app.request("/api/v1/admin/audit/events?page=1&limit=3", {
      headers: hdr(sa.data.accessToken),
    }, DEV_ENV)).json()) as { data: { items: unknown[]; total: number; hasMore: boolean } };
    assert.equal(page1.data.items.length, 3);
    assert.ok(page1.data.total > 3);
    assert.equal(page1.data.hasMore, true);

    // 13. Audit immutability: API has NO edit/delete routes & DB blocks UPDATE/DELETE
    assert.equal(
      (await app.request(`/api/v1/admin/audit/events/${eventId}`, {
        method: "DELETE",
        headers: hdr(sa.data.accessToken),
      }, DEV_ENV)).status,
      404,
    );
    assert.equal(
      (await app.request(`/api/v1/admin/audit/events/${eventId}`, {
        method: "PATCH",
        headers: hdr(sa.data.accessToken),
        body: JSON.stringify({ action: "tampered" }),
      }, DEV_ENV)).status,
      404,
    );

    await assert.rejects(() =>
      client.query(`UPDATE public.audit_logs SET action = 'tampered' WHERE id = $1`, [eventId]),
    );
    await assert.rejects(() =>
      client.query(`DELETE FROM public.audit_logs WHERE id = $1`, [eventId]),
    );
    await assert.rejects(() =>
      client.query(`DELETE FROM public.admin_action_history`),
    );
    await assert.rejects(() =>
      client.query(`DELETE FROM public.account_status_history`),
    );
  });
});
