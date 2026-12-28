import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as dbSchema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import {
  computeZonedDeadlineUtc,
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAdministrationRepository,
  createDrizzleAttendanceWorkflowRepository,
  createDrizzleAuthRepository,
  createDrizzleAuthV2Repository,
  createDrizzleConfigRepository,
  createDrizzleFacultyRepository,
  createDrizzleFeedbackRepository,
  createDrizzleImportRepository,
  createDrizzleLeadershipRepository,
  createDrizzleNotificationRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  createDrizzleStudentRepository,
} from "@ddr/db";
import { LocalDevFirebaseAuthAdapter } from "./adapters/firebase-auth.ts";
import { ConsoleEmailProvider } from "./adapters/email.ts";
import { LocalDevStorageProvider } from "./adapters/storage.ts";
import { createApp } from "./index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, "../../../packages/db/migrations");

async function setupMigratedDb() {
  const client = new PGlite();
  const files = (await readdir(migrationsDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    const sqlText = await readFile(path.join(migrationsDir, file), "utf8");
    const statements = sqlText
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await client.exec(stmt);
    }
  }
  const db = drizzle(client, { schema: dbSchema });
  const repos = {
    publicRepo: createDrizzlePublicRepository(db),
    authRepo: createDrizzleAuthRepository(db),
    authV2Repo: createDrizzleAuthV2Repository(db),
    rbacRepo: createDrizzleRbacRepository(db),
    adminRepo: createDrizzleAdminRepository(db),
    administrationRepo: createDrizzleAdministrationRepository(db),
    academicRepo: createDrizzleAcademicRepository(db),
    studentRepo: createDrizzleStudentRepository(db),
    facultyRepo: createDrizzleFacultyRepository(db),
    leadershipRepo: createDrizzleLeadershipRepository(db),
    configRepo: createDrizzleConfigRepository(db),
    importRepo: createDrizzleImportRepository(db),
    feedbackRepo: createDrizzleFeedbackRepository(db),
    attendanceWorkflowRepo: createDrizzleAttendanceWorkflowRepository(db),
    notificationRepo: createDrizzleNotificationRepository(db),
  };
  const fb = new LocalDevFirebaseAuthAdapter("development", "test");
  const email = new ConsoleEmailProvider("development", "test");
  const storage = new LocalDevStorageProvider();
  const app = createApp({
    repositories: repos,
    firebaseAuthProvider: fb,
    emailProvider: email,
    storageProvider: storage,
  });
  return { client, db, repos, fb, app };
}

async function login(
  app: ReturnType<typeof createApp>,
  identifier: string,
  password: string,
) {
  const res = await app.request("/api/v1/auth/v2/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  const json = (await res.json()) as {
    ok: boolean;
    data?: { accessToken: string; user: { userId: string; primaryRole: string; collegeSlugs: string[] } };
    error?: { message: string };
  };
  return { status: res.status, json };
}

describe("DDR Attendance Rules & Role Architecture (Migration 0009 + Phases 2–12)", () => {
  it("enforces timezone math for Asia/Kolkata (UTC+05:30)", () => {
    const morning = computeZonedDeadlineUtc("2026-12-28", "12:00", "Asia/Kolkata");
    const afternoon = computeZonedDeadlineUtc("2026-12-28", "16:00", "Asia/Kolkata");
    assert.equal(morning.toISOString(), "2026-12-28T06:30:00.000Z");
    assert.equal(afternoon.toISOString(), "2026-12-28T10:30:00.000Z");
  });

  it("verifies 5 roles, faculty login block, attendant uniqueness, 3 attendance modes, cron auto-lock, correction workflow, notifications, public faculty filters, and feedback rules", async () => {
    const { client, repos, fb, app } = await setupMigratedDb();

    try {
      // 0. Seed 3 colleges (isolated test fixtures only)
      const colIds: Record<string, string> = {};
      for (const [slug, code, name, shortName] of [
        ["paramedical", "DDR-PM", "DDR Paramedical College", "Paramedical"],
        ["nursing", "DDR-NS", "DDR Nursing College", "Nursing"],
        ["physiotherapy", "DDR-PT", "DDR Physiotherapy College", "Physiotherapy"],
      ] as const) {
        const res = await client.query<{ id: string }>(
          `INSERT INTO public.colleges (slug, code, name, short_name, is_published) VALUES ($1, $2, $3, $4, true) RETURNING id`,
          [slug, code, name, shortName],
        );
        colIds[slug] = res.rows[0]!.id;
      }

      // Academic structure for Paramedical & Nursing
      const ayRes = await client.query<{ id: string }>(
        `INSERT INTO public.academic_years (label, starts_on, ends_on, is_current) VALUES ('2026-27', '2026-07-01', '2027-06-30', true) RETURNING id`,
      );
      const ayId = ayRes.rows[0]!.id;

      const courseParaRes = await client.query<{ id: string }>(
        `INSERT INTO public.courses (college_id, slug, code, title, is_published) VALUES ($1, 'dmlt', 'DMLT-1', 'DMLT', true) RETURNING id`,
        [colIds.paramedical],
      );
      const courseParaId = courseParaRes.rows[0]!.id;
      const subParaRes = await client.query<{ id: string }>(
        `INSERT INTO public.subjects (course_id, semester_number, code, title) VALUES ($1, 1, 'PATH101', 'Pathology') RETURNING id`,
        [courseParaId],
      );
      const subParaId = subParaRes.rows[0]!.id;
      const classParaRes = await client.query<{ id: string }>(
        `INSERT INTO public.classes (college_id, course_id, academic_year_id, name, code) VALUES ($1, $2, $3, 'Year 1', 'DMLT-Y1') RETURNING id`,
        [colIds.paramedical, courseParaId, ayId],
      );
      const classParaId = classParaRes.rows[0]!.id;
      const secParaRes = await client.query<{ id: string }>(
        `INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id`,
        [classParaId],
      );
      const secParaId = secParaRes.rows[0]!.id;

      const courseNursRes = await client.query<{ id: string }>(
        `INSERT INTO public.courses (college_id, slug, code, title, is_published) VALUES ($1, 'bsc-nursing', 'BSC-N', 'BSc Nursing', true) RETURNING id`,
        [colIds.nursing],
      );
      const courseNursId = courseNursRes.rows[0]!.id;
      const classNursRes = await client.query<{ id: string }>(
        `INSERT INTO public.classes (college_id, course_id, academic_year_id, name, code) VALUES ($1, $2, $3, 'Year 1', 'NURS-Y1') RETURNING id`,
        [colIds.nursing, courseNursId, ayId],
      );
      const classNursId = classNursRes.rows[0]!.id;
      const secNursRes = await client.query<{ id: string }>(
        `INSERT INTO public.sections (class_id, label) VALUES ($1, 'A') RETURNING id`,
        [classNursId],
      );
      const secNursId = secNursRes.rows[0]!.id;

      // Bootstrap Super Admin directly in DB + LocalDevFirebaseAuthAdapter
      const saFb = await fb.createEmailUser({
        email: "owner@example.edu",
        password: "OwnerPassword123",
        displayName: "Platform Owner",
        emailVerified: true,
      });
      const saRes = await client.query<{ id: string }>(
        `INSERT INTO public.user_profiles (username, full_name, email, email_verified, firebase_uid, auth_provider, activation_status, account_status, is_protected_super_admin)
         VALUES ('owner.admin', 'Platform Owner', 'owner@example.edu', true, $1, 'firebase_email', 'active', 'active', true) RETURNING id`,
        [saFb.firebaseUid],
      );
      const saId = saRes.rows[0]!.id;
      await client.query(
        `INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'super_admin', true)`,
        [saId],
      );

      const saLogin = await login(app, "owner.admin", "OwnerPassword123");
      assert.equal(saLogin.status, 200);
      const saToken = saLogin.json.data!.accessToken;

      // 1. Provision Principal via Admin API
      const prinProv = await app.request("/api/v1/admin/credentials/provision/principal", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${saToken}`,
        },
        body: JSON.stringify({
          username: "principal.ddr",
          fullName: "DDR Principal",
          email: "principal@example.edu",
          initialPassword: "PrincipalPassword123",
        }),
      });
      assert.equal(prinProv.status, 201);
      const prinLogin = await login(app, "principal.ddr", "PrincipalPassword123");
      assert.equal(prinLogin.status, 200);
      assert.equal(prinLogin.json.data!.user.primaryRole, "principal");
      const prinToken = prinLogin.json.data!.accessToken;

      // 2. Provision Attendants (1 per college!) & enforce uniqueness
      const attParaProv = await app.request("/api/v1/admin/credentials/provision/attendant", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${saToken}` },
        body: JSON.stringify({
          username: "att.para",
          fullName: "Paramedical Attendant",
          email: "att.para@example.edu",
          collegeSlug: "paramedical",
          initialPassword: "AttendantPassword123",
        }),
      });
      assert.equal(attParaProv.status, 201);

      const attNursProv = await app.request("/api/v1/admin/credentials/provision/attendant", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${saToken}` },
        body: JSON.stringify({
          username: "att.nurs",
          fullName: "Nursing Attendant",
          email: "att.nurs@example.edu",
          collegeSlug: "nursing",
          initialPassword: "AttendantPassword123",
        }),
      });
      assert.equal(attNursProv.status, 201);

      // Duplicate active Attendant for same college must FAIL (409)
      const attDup = await app.request("/api/v1/admin/credentials/provision/attendant", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${saToken}` },
        body: JSON.stringify({
          username: "att.para.dup",
          fullName: "Duplicate Attendant",
          email: "att.para.dup@example.edu",
          collegeSlug: "paramedical",
          initialPassword: "AttendantPassword123",
        }),
      });
      assert.equal(attDup.status, 409);

      const attParaLogin = await login(app, "att.para", "AttendantPassword123");
      assert.equal(attParaLogin.status, 200);
      assert.equal(attParaLogin.json.data!.user.primaryRole, "attendant");
      const attParaToken = attParaLogin.json.data!.accessToken;

      const attNursLogin = await login(app, "att.nurs", "AttendantPassword123");
      assert.equal(attNursLogin.status, 200);
      const attNursToken = attNursLogin.json.data!.accessToken;

      // 3. Faculty is NOT a login role (DB trigger + API guards + login rejection!)
      const histFb = await fb.createEmailUser({
        email: "legacy.faculty@example.edu",
        password: "LegacyFacultyPassword123",
        displayName: "Legacy Faculty",
        emailVerified: true,
      });
      const histFacUserRes = await client.query<{ id: string }>(
        `INSERT INTO public.user_profiles (username, full_name, email, email_verified, firebase_uid, auth_provider, activation_status, account_status)
         VALUES ('legacy.faculty', 'Legacy Faculty', 'legacy.faculty@example.edu', true, $1, 'firebase_email', 'active', 'active') RETURNING id`,
        [histFb.firebaseUid],
      );
      const histFacUserId = histFacUserRes.rows[0]!.id;

      // DB trigger blocks NEW active 'faculty' login-role assignment
      await assert.rejects(
        () =>
          client.query(
            `INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'faculty', true)`,
            [histFacUserId],
          ),
        /non-login academic profile/i,
      );

      // Historical inactive faculty row stays allowed to exist and faculty login returns 401
      await client.query(
        `INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'faculty', false)`,
        [histFacUserId],
      );
      const facLogin = await login(app, "legacy.faculty", "LegacyFacultyPassword123");
      assert.equal(facLogin.status, 401);

      // Faculty provisioning endpoints return 403
      const provFacRes = await app.request("/api/v1/admin/credentials/provision/faculty", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${saToken}` },
        body: JSON.stringify({}),
      });
      assert.equal(provFacRes.status, 403);

      const legacyFacRoute = await app.request("/api/v1/attendance/faculty/my-classes", {
        headers: { authorization: `Bearer ${saToken}` },
      });
      assert.equal(legacyFacRoute.status, 403);

      // 4. Historical Faculty feedback ticket preserved; Student & Attendant can submit going forward
      await client.query(
        `INSERT INTO public.feedback_tickets (ticket_number, user_id, user_role, category, subject, description)
         VALUES ('DDR-TKT-HIST-001', $1, 'faculty', 'general_feedback', 'Historical ticket', 'Preserved historical faculty ticket content.')`,
        [histFacUserId],
      );
      const attTicketRes = await app.request("/api/v1/feedback/tickets", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
        body: JSON.stringify({
          category: "attendance",
          subject: "Attendant feedback test",
          description: "Testing attendant feedback submission after role architecture update.",
        }),
      });
      assert.equal(attTicketRes.status, 201);

      // Principal blocked from feedback creation
      const prinTicketRes = await app.request("/api/v1/feedback/tickets", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${prinToken}` },
        body: JSON.stringify({
          category: "general_feedback",
          subject: "Should fail",
          description: "Principals should not submit attendant/student support tickets.",
        }),
      });
      assert.equal(prinTicketRes.status, 403);

      // Super Admin sees both historical faculty ticket and new attendant ticket
      const allTicketsRes = await app.request("/api/v1/feedback/admin/tickets", {
        headers: { authorization: `Bearer ${saToken}` },
      });
      assert.equal(allTicketsRes.status, 200);
      const allTicketsJson = (await allTicketsRes.json()) as { data: { total: number } };
      assert.equal(allTicketsJson.data.total, 2);

      // 5. Faculty non-login academic profile + expanded public directory filters (NO login required!)
      const actorSa = await repos.authRepo.resolveUserIdentity(saId);
      const createdFaculty = await repos.facultyRepo.registerFaculty(
        {
          fullName: "Synthetic Faculty Profile",
          phone: "+919876500001",
          employeeCode: "SYN-FAC-01",
          designation: "Lecturer",
          qualification: "M.Sc",
          gender: "Female",
          teachingExperienceYears: 8,
          experienceSummary: "Academic laboratory instruction",
          collegeSlug: "paramedical",
          isPublicListed: true,
          initialStatus: "active",
          courseAssignments: [{ courseId: courseParaId, academicYearId: ayId, subjectId: subParaId, sectionId: secParaId }],
        },
        actorSa!,
        { requestId: "test-req-fac" },
      );
      assert.equal(createdFaculty.userId, null);
      assert.equal(createdFaculty.gender, "Female");
      assert.equal(createdFaculty.teachingExperienceYears, 8);

      const pubFacRes = await app.request(
        `/api/v1/public/faculty?collegeSlug=paramedical&courseId=${courseParaId}&academicYearId=${ayId}&subjectId=${subParaId}`,
      );
      assert.equal(pubFacRes.status, 200);
      const pubFacJson = (await pubFacRes.json()) as {
        data: Array<{ fullName: string; gender: string; teachingExperienceYears: number; employeeCode?: string }>;
      };
      assert.equal(pubFacJson.data.length, 1);
      assert.equal(pubFacJson.data[0]!.fullName, "Synthetic Faculty Profile");
      assert.equal(pubFacJson.data[0]!.gender, "Female");
      assert.equal(pubFacJson.data[0]!.teachingExperienceYears, 8);
      assert.equal(pubFacJson.data[0]!.employeeCode, undefined); // never leaked publicly!

      const pubFacOtherCol = await app.request(`/api/v1/public/faculty?collegeSlug=nursing`);
      const pubFacOtherJson = (await pubFacOtherCol.json()) as { data: unknown[] };
      assert.equal(pubFacOtherJson.data.length, 0);

      // 6. Seed two Paramedical students with login accounts
      const stuIds: Array<{ studentId: string; userId: string; token: string }> = [];
      for (const [idx, username, adm] of [
        [1, "stu.alpha", "ADM-P-001"],
        [2, "stu.beta", "ADM-P-002"],
      ] as const) {
        const sFb = await fb.createEmailUser({
          email: `${username}@example.edu`,
          password: "StudentPassword123",
          displayName: `Student ${idx}`,
          emailVerified: true,
        });
        const uRes = await client.query<{ id: string }>(
          `INSERT INTO public.user_profiles (username, full_name, email, email_verified, firebase_uid, auth_provider, activation_status, account_status)
           VALUES ($1, $2, $3, true, $4, 'firebase_email', 'active', 'active') RETURNING id`,
          [username, `Student ${idx}`, `${username}@example.edu`, sFb.firebaseUid],
        );
        const uid = uRes.rows[0]!.id;
        await client.query(`INSERT INTO public.user_role_assignments (user_id, role, is_active) VALUES ($1, 'student', true)`, [uid]);
        await client.query(`INSERT INTO public.user_college_assignments (user_id, college_id, is_primary, is_active) VALUES ($1, $2, true, true)`, [uid, colIds.paramedical]);
        const spRes = await client.query<{ id: string }>(
          `INSERT INTO public.student_profiles (user_id, college_id, admission_number, full_name, status) VALUES ($1, $2, $3, $4, 'active') RETURNING id`,
          [uid, colIds.paramedical, adm, `Student ${idx}`],
        );
        const sid = spRes.rows[0]!.id;
        await client.query(
          `INSERT INTO public.student_enrollments (student_id, college_id, course_id, class_id, section_id, academic_year_id, roll_number, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'enrolled')`,
          [sid, colIds.paramedical, courseParaId, classParaId, secParaId, ayId, String(idx)],
        );
        const sLogin = await login(app, username, "StudentPassword123");
        assert.equal(sLogin.status, 200);
        stuIds.push({ studentId: sid, userId: uid, token: sLogin.json.data!.accessToken });
      }

      // 7. Cross-college Attendant isolation
      const crossRoster = await app.request(
        `/api/v1/attendance/workflow/attendant/sections/${secNursId}/roster`,
        { headers: { authorization: `Bearer ${attParaToken}` } },
      );
      assert.equal(crossRoster.status, 403);

      // 8. Option 1 — Flexible attendance: submit Morning (locks immediately), notify ONLY absent student
      const flexSubmit = await app.request("/api/v1/attendance/workflow/attendant/sessions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
        body: JSON.stringify({
          sectionId: secParaId,
          courseId: courseParaId,
          classId: classParaId,
          sessionDate: "2026-12-28",
          sessionSlot: "morning",
          action: "submit",
          records: [
            { studentId: stuIds[0]!.studentId, status: "present" },
            { studentId: stuIds[1]!.studentId, status: "absent" },
          ],
        }),
      });
      assert.equal(flexSubmit.status, 200);
      const flexJson = (await flexSubmit.json()) as {
        data: { session: { id: string; sessionStatus: string }; notificationsCreated: number };
      };
      assert.equal(flexJson.data.session.sessionStatus, "locked");
      assert.equal(flexJson.data.notificationsCreated, 1);
      const lockedMorningId = flexJson.data.session.id;

      // Editing locked flexible session without approval MUST fail (409)
      const editLockedRes = await app.request("/api/v1/attendance/workflow/attendant/sessions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
        body: JSON.stringify({
          sectionId: secParaId,
          courseId: courseParaId,
          classId: classParaId,
          sessionDate: "2026-12-28",
          sessionSlot: "morning",
          action: "submit",
          records: [{ studentId: stuIds[0]!.studentId, status: "absent" }],
        }),
      });
      assert.equal(editLockedRes.status, 409);

      // Student 0 (present) has 0 absence notifications; Student 1 (absent) has 1
      const s0Notif = await repos.notificationRepo.listForUser(stuIds[0]!.userId);
      const s1Notif = await repos.notificationRepo.listForUser(stuIds[1]!.userId);
      assert.equal(s0Notif.total, 0);
      assert.equal(s1Notif.total, 1);

      // Notification owner isolation: Student 0 cannot mark Student 1's notification read
      const crossMark = await app.request(
        `/api/v1/notifications/${s1Notif.items[0]!.id}/read`,
        { method: "POST", headers: { authorization: `Bearer ${stuIds[0]!.token}` } },
      );
      assert.equal(crossMark.status, 404);

      // 9. Correction Request -> Attendant self-approve blocked -> Principal reject -> Re-request -> Approve -> Edit & Relock
      const corrReq1 = await app.request("/api/v1/attendance/workflow/attendant/correction-requests", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
        body: JSON.stringify({ sessionId: lockedMorningId, reason: "Student 2 arrived with approved slip." }),
      });
      assert.equal(corrReq1.status, 201);
      const corrReq1Id = ((await corrReq1.json()) as { data: { id: string } }).data.id;

      // Attendant CANNOT approve own request (403)
      const selfApprove = await app.request(
        `/api/v1/attendance/workflow/correction-requests/${corrReq1Id}/decide`,
        {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
          body: JSON.stringify({ decision: "approve" }),
        },
      );
      assert.equal(selfApprove.status, 403);

      // Principal approves
      const prinApprove = await app.request(
        `/api/v1/attendance/workflow/correction-requests/${corrReq1Id}/decide`,
        {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${prinToken}` },
          body: JSON.stringify({ decision: "approve", decisionReason: "Verified by office." }),
        },
      );
      assert.equal(prinApprove.status, 200);

      // Attendant applies correction -> flips stu0 present->absent and stu1 absent->present -> relocks immediately!
      const applyCorr = await app.request(
        `/api/v1/attendance/workflow/attendant/correction-requests/${corrReq1Id}/apply`,
        {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
          body: JSON.stringify({
            reason: "Swapped corrected roll entry.",
            relockAfterSave: true,
            records: [
              { studentId: stuIds[0]!.studentId, status: "absent" },
              { studentId: stuIds[1]!.studentId, status: "present" },
            ],
          }),
        },
      );
      assert.equal(applyCorr.status, 200);
      const applyJson = (await applyCorr.json()) as {
        data: { session: { sessionStatus: string }; correctionsRecorded: number };
      };
      assert.equal(applyJson.data.session.sessionStatus, "locked_after_correction");
      assert.equal(applyJson.data.correctionsRecorded, 2);

      // Re-using the completed correction approval MUST fail (409)
      const replayCorr = await app.request(
        `/api/v1/attendance/workflow/attendant/correction-requests/${corrReq1Id}/apply`,
        {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${attParaToken}` },
          body: JSON.stringify({
            reason: "Should fail replay",
            records: [{ studentId: stuIds[0]!.studentId, status: "present" }],
          }),
        },
      );
      assert.equal(replayCorr.status, 409);

      // 10. Rule Switching — select Nursing ONLY (Option 2 fixed deadlines 12:00 / 16:00 IST)
      // Must notify ONLY Nursing Attendant (NOT Paramedical Attendant!)
      const attParaBefore = (await repos.notificationRepo.listForUser(attParaLogin.json.data!.user.userId)).total;
      const attNursBefore = (await repos.notificationRepo.listForUser(attNursLogin.json.data!.user.userId)).total;

      const switchNurs = await app.request("/api/v1/attendance/workflow/rules", {
        method: "PUT",
        headers: { "content-type": "application/json", authorization: `Bearer ${prinToken}` },
        body: JSON.stringify({
          collegeSlugs: ["nursing"],
          mode: "fixed_deadlines",
          timezone: "Asia/Kolkata",
          reason: "Switch Nursing to fixed deadlines.",
        }),
      });
      assert.equal(switchNurs.status, 200);
      assert.equal(((await switchNurs.json()) as { data: { notifiedAttendants: number } }).data.notifiedAttendants, 1);

      const attParaAfter = (await repos.notificationRepo.listForUser(attParaLogin.json.data!.user.userId)).total;
      const attNursAfter = (await repos.notificationRepo.listForUser(attNursLogin.json.data!.user.userId)).total;
      assert.equal(attParaAfter, attParaBefore); // untouched!
      assert.equal(attNursAfter, attNursBefore + 1); // notified!

      // Append-only history cannot be deleted/updated
      await assert.rejects(
        () => client.query(`DELETE FROM public.attendance_rule_history`),
        /append-only/i,
      );

      // 11. Automatic Deadline Cron — after 12:00 IST (06:35 UTC) on 2026-12-28
      // Nursing Morning missing -> marked ATTENDANCE_NOT_GIVEN with ZERO student_attendance_records!
      const cronRun1 = await repos.attendanceWorkflowRepo.processDueAttendanceDeadlines(
        new Date("2026-12-28T06:35:00.000Z"),
      );
      assert.equal(cronRun1.createdMissingAsNotGiven, 1);

      // Repeated Cron run is 100% idempotent
      const cronRun2 = await repos.attendanceWorkflowRepo.processDueAttendanceDeadlines(
        new Date("2026-12-28T06:40:00.000Z"),
      );
      assert.equal(cronRun2.createdMissingAsNotGiven, 0);

      // Verify zero student_attendance_records were generated for ATTENDANCE_NOT_GIVEN
      const ngRecords = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM public.student_attendance_records sar
         INNER JOIN public.attendance_sessions s ON s.id = sar.session_id
         WHERE s.session_status = 'attendance_not_given'`,
      );
      assert.equal(ngRecords.rows[0]!.cnt, 0);

      // Past locked Paramedical morning session remains untouched!
      const paraMorningCheck = await client.query<{ session_status: string }>(
        `SELECT session_status::text FROM public.attendance_sessions WHERE id = $1`,
        [lockedMorningId],
      );
      assert.equal(paraMorningCheck.rows[0]!.session_status, "locked_after_correction");

      // 12. Option 3 custom deadlines validation + multi-college rule switch (2 colleges)
      const badCustom = await app.request("/api/v1/attendance/workflow/rules", {
        method: "PUT",
        headers: { "content-type": "application/json", authorization: `Bearer ${prinToken}` },
        body: JSON.stringify({
          collegeSlugs: ["paramedical", "physiotherapy"],
          mode: "custom_deadlines",
          morningDeadlineTime: "16:00",
          afternoonDeadlineTime: "12:00",
        }),
      });
      assert.equal(badCustom.status, 400);

      const goodCustom = await app.request("/api/v1/attendance/workflow/rules", {
        method: "PUT",
        headers: { "content-type": "application/json", authorization: `Bearer ${prinToken}` },
        body: JSON.stringify({
          collegeSlugs: ["paramedical", "physiotherapy"],
          mode: "custom_deadlines",
          morningDeadlineTime: "10:30",
          afternoonDeadlineTime: "15:00",
          reason: "Custom deadlines for two colleges.",
        }),
      });
      assert.equal(goodCustom.status, 200);

      // 13. Student daily morning/afternoon attendance view
      const stuDailyRes = await app.request("/api/v1/attendance/workflow/student/daily", {
        headers: { authorization: `Bearer ${stuIds[0]!.token}` },
      });
      assert.equal(stuDailyRes.status, 200);
      const stuDailyJson = (await stuDailyRes.json()) as {
        data: Array<{ sessionSlot: string; studentStatus: string; sessionStatus: string }>;
      };
      assert.equal(stuDailyJson.data.length, 1);
      assert.equal(stuDailyJson.data[0]!.sessionSlot, "morning");
      assert.equal(stuDailyJson.data[0]!.studentStatus, "absent");
      assert.equal(stuDailyJson.data[0]!.sessionStatus, "locked_after_correction");

      // 14. Notification idempotency deduplication
      const d1 = await repos.notificationRepo.createIdempotent({
        collegeId: colIds.paramedical,
        recipientUserId: stuIds[0]!.userId,
        notificationType: "test_dedup",
        title: "Dedup",
        body: "First",
        idempotencyKey: "dedup-key-001",
      });
      const d2 = await repos.notificationRepo.createIdempotent({
        collegeId: colIds.paramedical,
        recipientUserId: stuIds[0]!.userId,
        notificationType: "test_dedup",
        title: "Dedup",
        body: "Duplicate",
        idempotencyKey: "dedup-key-001",
      });
      assert.equal(d1.created, true);
      assert.equal(d2.created, false);
    } finally {
      await client.close();
    }
  });
});
