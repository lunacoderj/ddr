import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as dbSchema from "@ddr/db/schema";
import { PGlite } from "../../../packages/db/node_modules/@electric-sql/pglite/dist/index.js";
import { drizzle } from "../../../packages/db/node_modules/drizzle-orm/pglite/index.js";
import {
  createDrizzleAcademicRepository,
  createDrizzleAdminRepository,
  createDrizzleAdministrationRepository,
  createDrizzleAttendanceWorkflowRepository,
  createDrizzleAuthRepository,
  createDrizzleAuthV2Repository,
  createDrizzleConfigRepository,
  createDrizzleDynamicAcademicRepository,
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
const seedSqlPath = path.resolve(
  __dirname,
  "../../../packages/db/seeds/preliminary_ddr_courses_pending.sql",
);

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
const SPOOFED_PNG = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e]);

async function setupEnv() {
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
    dynamicAcademicRepo: createDrizzleDynamicAcademicRepository(db),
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

  // Seed 3 constituent colleges
  const colRows = await db
    .insert(dbSchema.colleges)
    .values([
      { slug: "nursing", code: "NUR", name: "Nursing Baseline", shortName: "Nursing", isPublished: true, status: "published" },
      { slug: "paramedical", code: "PM", name: "Paramedical Baseline", shortName: "Paramedical", isPublished: true, status: "published" },
      { slug: "physiotherapy", code: "BPT", name: "Physiotherapy Baseline", shortName: "Physiotherapy", isPublished: true, status: "published" },
    ])
    .returning();

  // Seed Super Admin + Student (for RBAC tests)
  const saFb = await fb.createEmailUser({
    email: "sa@test.local",
    password: "SaPassword123!",
    displayName: "Super Admin Test",
    emailVerified: true,
  });
  const [saUser] = await db
    .insert(dbSchema.userProfiles)
    .values({
      username: "sa.admin",
      fullName: "Super Admin Test",
      email: "sa@test.local",
      emailVerified: true,
      firebaseUid: saFb.firebaseUid,
      authProvider: "firebase_email",
      activationStatus: "active",
      accountStatus: "active",
      isProtectedSuperAdmin: true,
    })
    .returning();
  await db.insert(dbSchema.userRoleAssignments).values({
    userId: saUser!.id,
    role: "super_admin",
    isActive: true,
  });

  const stuFb = await fb.createEmailUser({
    email: "stu@test.local",
    password: "StuPassword123!",
    displayName: "Student Test",
    emailVerified: true,
  });
  const [stuUser] = await db
    .insert(dbSchema.userProfiles)
    .values({
      username: "stu.test",
      fullName: "Student Test",
      email: "stu@test.local",
      emailVerified: true,
      firebaseUid: stuFb.firebaseUid,
      authProvider: "firebase_email",
      activationStatus: "active",
      accountStatus: "active",
    })
    .returning();
  await db.insert(dbSchema.userRoleAssignments).values({
    userId: stuUser!.id,
    role: "student",
    isActive: true,
  });
  await db.insert(dbSchema.userCollegeAssignments).values({
    userId: stuUser!.id,
    collegeId: colRows[0]!.id,
    isPrimary: true,
  });

  async function login(identifier: string, password: string) {
    const res = await app.request("/api/v1/auth/v2/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });
    const json = (await res.json()) as { ok: boolean; data?: { accessToken: string } };
    assert.equal(res.status, 200);
    assert.equal(json.ok, true);
    return json.data!.accessToken;
  }

  return { client, db, app, storage, colRows, login };
}

describe("Dynamic Academic Management (Migration 0010)", () => {
  it("supports end-to-end CRUD, media security, curriculum hierarchy, archive/delete protection, RBAC, and public visibility", async () => {
    const { client, app, storage, colRows, login } = await setupEnv();
    try {
      const saToken = await login("sa.admin", "SaPassword123!");
      const stuToken = await login("stu.test", "StuPassword123!");
      const saHeaders = { authorization: `Bearer ${saToken}`, "content-type": "application/json" };

      // 1. RBAC: unauthenticated 401, student 403
      const unauth = await app.request("/api/v1/admin/academic-content/colleges");
      assert.equal(unauth.status, 401);
      const forbidden = await app.request("/api/v1/admin/academic-content/colleges", {
        headers: { authorization: `Bearer ${stuToken}` },
      });
      assert.equal(forbidden.status, 403);

      // 2. Run preliminary pending seed SQL & verify 11 pending draft courses + DDR Hospital only on Physiotherapy
      const seedSql = await readFile(seedSqlPath, "utf8");
      await client.exec(seedSql);

      const listPending = await app.request("/api/v1/admin/academic-content/courses", { headers: saHeaders });
      assert.equal(listPending.status, 200);
      const pendingJson = (await listPending.json()) as { ok: true; data: Array<{ status: string; verificationStatus: string; isPublished: boolean }> };
      assert.equal(pendingJson.data.length, 11);
      assert.ok(pendingJson.data.every((c) => c.status === "draft" && c.verificationStatus === "pending" && !c.isPublished));

      // Public API MUST return 0 courses while all 11 are draft/pending
      const pubCoursesEmpty = await app.request("/api/v1/public/academic/courses");
      assert.equal(pubCoursesEmpty.status, 200);
      const pubCoursesEmptyJson = (await pubCoursesEmpty.json()) as { ok: true; data: unknown[] };
      assert.equal(pubCoursesEmptyJson.data.length, 0);

      // DDR Hospital associated ONLY with Physiotherapy
      const pubColleges = await app.request("/api/v1/public/academic/colleges");
      const pubColJson = (await pubColleges.json()) as {
        ok: true;
        data: Array<{ slug: string; name: string; associatedHospitalName: string | null }>;
      };
      assert.equal(pubColJson.data.length, 3);
      const physio = pubColJson.data.find((c) => c.slug === "physiotherapy");
      assert.equal(physio?.associatedHospitalName, "DDR Hospital");
      assert.equal(pubColJson.data.find((c) => c.slug === "nursing")?.associatedHospitalName, null);
      assert.equal(pubColJson.data.find((c) => c.slug === "paramedical")?.associatedHospitalName, null);

      // 3. Edit college metadata
      const nursingCol = colRows.find((c) => c.slug === "nursing")!;
      const editCol = await app.request(`/api/v1/admin/academic-content/colleges/${nursingCol.id}`, {
        method: "PATCH",
        headers: saHeaders,
        body: JSON.stringify({ shortDescription: "Updated nursing description", city: "Test City" }),
      });
      assert.equal(editCol.status, 200);

      // 4. Create draft course, upload spoofed image (must reject 400), upload valid PNG + PDF
      const createCourseRes = await app.request("/api/v1/admin/academic-content/courses", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          collegeId: nursingCol.id,
          slug: "test-synthetic-course",
          code: "SYN-01",
          title: "Synthetic Verification Course",
          durationValue: 2,
          durationUnit: "years",
          eligibilityText: "Synthetic eligibility",
          status: "draft",
          verificationStatus: "pending",
        }),
      });
      assert.equal(createCourseRes.status, 201);
      const course = ((await createCourseRes.json()) as { data: { id: string; slug: string } }).data;

      // Spoofed PNG magic bytes rejected
      const badForm = new FormData();
      badForm.append("purpose", "course_gallery");
      badForm.append("file", new File([SPOOFED_PNG], "evil.png", { type: "image/png" }));
      const badUpload = await app.request("/api/v1/admin/academic-content/media/upload", {
        method: "POST",
        headers: { authorization: `Bearer ${saToken}` },
        body: badForm,
      });
      assert.equal(badUpload.status, 400);

      // Valid PNG upload
      const pngForm = new FormData();
      pngForm.append("purpose", "course_gallery");
      pngForm.append("file", new File([VALID_PNG], "lab photo.png", { type: "image/png" }));
      const pngUpload = await app.request("/api/v1/admin/academic-content/media/upload", {
        method: "POST",
        headers: { authorization: `Bearer ${saToken}` },
        body: pngForm,
      });
      assert.equal(pngUpload.status, 201);
      const pngMeta = ((await pngUpload.json()) as { data: { storageKey: string; publicPath: string } }).data;

      // Attach image to DRAFT course -> MUST remain inaccessible publicly (404)!
      const addCourseImg = await app.request("/api/v1/admin/academic-content/course-images", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          courseId: course.id,
          storageKey: pngMeta.storageKey,
          imageUrl: pngMeta.publicPath,
          imageTitle: "Draft Lab Photo",
          imageCategory: "laboratory",
        }),
      });
      assert.equal(addCourseImg.status, 201);

      const draftMedia = await app.request(pngMeta.publicPath);
      assert.equal(draftMedia.status, 404);

      // Feedback & path traversal keys MUST be blocked publicly
      await storage.put("feedback/secret/doc.pdf", VALID_PDF, "application/pdf");
      const fbLeak = await app.request("/api/v1/public/academic/media/feedback/secret/doc.pdf");
      assert.equal(fbLeak.status, 404);
      const traversal = await app.request("/api/v1/public/academic/media/academic/../feedback/secret/doc.pdf");
      assert.equal(traversal.status, 404);

      // Valid PDF upload for course syllabus
      const pdfForm = new FormData();
      pdfForm.append("purpose", "course_syllabus");
      pdfForm.append("file", new File([VALID_PDF], "syllabus.pdf", { type: "application/pdf" }));
      const pdfUpload = await app.request("/api/v1/admin/academic-content/media/upload", {
        method: "POST",
        headers: { authorization: `Bearer ${saToken}` },
        body: pdfForm,
      });
      assert.equal(pdfUpload.status, 201);
      const pdfMeta = ((await pdfUpload.json()) as { data: { storageKey: string; publicPath: string } }).data;

      // 5. Add Curriculum Year -> Semester -> Subject -> Published & Private Resource + Training
      const yrRes = await app.request("/api/v1/admin/academic-content/curriculum-years", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({ courseId: course.id, yearNumber: 1, yearTitle: "First Year" }),
      });
      assert.equal(yrRes.status, 201);
      const yr = ((await yrRes.json()) as { data: { id: string } }).data;

      const semRes = await app.request("/api/v1/admin/academic-content/curriculum-semesters", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({ courseId: course.id, academicYearId: yr.id, semesterNumber: 1, semesterName: "Semester I" }),
      });
      assert.equal(semRes.status, 201);
      const sem = ((await semRes.json()) as { data: { id: string } }).data;

      const subRes = await app.request("/api/v1/admin/academic-content/subjects", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          courseId: course.id,
          courseAcademicYearId: yr.id,
          curriculumSemesterId: sem.id,
          code: "SYN-101",
          title: "Foundations Synthetic",
          subjectType: "Theory",
          theoryHours: 60,
          practicalHours: 20,
          status: "published",
        }),
      });
      assert.equal(subRes.status, 201);
      const sub = ((await subRes.json()) as { data: { id: string } }).data;

      // Add one published resource and one private resource
      await app.request("/api/v1/admin/academic-content/subject-resources", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          subjectId: sub.id,
          resourceTitle: "Public Notes",
          resourceType: "External Link",
          resourceUrl: "https://example.org/notes",
          isPublished: true,
        }),
      });
      await app.request("/api/v1/admin/academic-content/subject-resources", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          subjectId: sub.id,
          resourceTitle: "Internal Draft Notes",
          resourceType: "External Link",
          resourceUrl: "https://example.org/private",
          isPublished: false,
        }),
      });

      const trainRes = await app.request("/api/v1/admin/academic-content/training", {
        method: "POST",
        headers: saHeaders,
        body: JSON.stringify({
          courseId: course.id,
          courseAcademicYearId: yr.id,
          trainingTitle: "Clinical Ward Rotation",
          trainingType: "Clinical",
          duration: "4 weeks",
        }),
      });
      assert.equal(trainRes.status, 201);

      // 6. Hard delete blocked by dependents (409)
      const blockedDel = await app.request(`/api/v1/admin/academic-content/courses/${course.id}`, {
        method: "DELETE",
        headers: saHeaders,
      });
      assert.equal(blockedDel.status, 409);

      // Draft course still hidden publicly
      const draftDetail = await app.request(`/api/v1/public/academic/courses/${course.slug}`);
      assert.equal(draftDetail.status, 404);

      // 7. Publish & verify course -> visible publicly WITH nested curriculum, ONLY published resources, training & media!
      const pubRes = await app.request(`/api/v1/admin/academic-content/courses/${course.id}`, {
        method: "PATCH",
        headers: saHeaders,
        body: JSON.stringify({
          status: "published",
          verificationStatus: "verified",
          syllabusDocumentUrl: pdfMeta.publicPath,
        }),
      });
      assert.equal(pubRes.status, 200);

      const liveDetailRes = await app.request(`/api/v1/public/academic/courses/${course.slug}`);
      assert.equal(liveDetailRes.status, 200);
      const liveDetail = ((await liveDetailRes.json()) as {
        data: {
          curriculumYears: Array<{ semesters: Array<{ subjects: Array<{ resources: Array<{ resourceTitle: string }> }> }> }>;
          training: unknown[];
          images: unknown[];
        };
      }).data;
      assert.equal(liveDetail.curriculumYears.length, 1);
      assert.equal(liveDetail.curriculumYears[0]!.semesters[0]!.subjects[0]!.resources.length, 1);
      assert.equal(liveDetail.curriculumYears[0]!.semesters[0]!.subjects[0]!.resources[0]!.resourceTitle, "Public Notes");
      assert.equal(liveDetail.training.length, 1);
      assert.equal(liveDetail.images.length, 1);

      // Published media is now served with nosniff
      const liveMedia = await app.request(pngMeta.publicPath);
      assert.equal(liveMedia.status, 200);
      assert.equal(liveMedia.headers.get("x-content-type-options"), "nosniff");

      // 8. Archive hides course & media again; restore brings back as draft
      const archRes = await app.request(`/api/v1/admin/academic-content/courses/${course.id}/archive`, {
        method: "POST",
        headers: saHeaders,
      });
      assert.equal(archRes.status, 200);
      assert.equal((await app.request(`/api/v1/public/academic/courses/${course.slug}`)).status, 404);
      assert.equal((await app.request(pngMeta.publicPath)).status, 404);

      const restoreRes = await app.request(`/api/v1/admin/academic-content/courses/${course.id}/restore`, {
        method: "POST",
        headers: saHeaders,
      });
      assert.equal(restoreRes.status, 200);
      const restored = ((await restoreRes.json()) as { data: { status: string; isPublished: boolean } }).data;
      assert.equal(restored.status, "draft");
      assert.equal(restored.isPublished, false);

      // 9. Audit logs recorded mutations
      const auditCount = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.audit_logs WHERE action LIKE 'dynamic_%' OR action LIKE 'course_%'`,
      );
      assert.ok(Number(auditCount.rows[0]!.cnt) >= 8);
    } finally {
      await client.close();
    }
  });
});
