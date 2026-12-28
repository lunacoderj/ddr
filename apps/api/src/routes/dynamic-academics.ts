import { Hono } from "hono";
import {
  ACADEMIC_IMAGE_MIME_TYPES,
  ACADEMIC_MEDIA_MAX_IMAGE_BYTES,
  ACADEMIC_MEDIA_MAX_PDF_BYTES,
  ACADEMIC_PDF_MIME_TYPES,
  AcademicEntityStatusSchema,
  AcademicMediaPurposeSchema,
  CourseVerificationStatusSchema,
  CreateCollegeImageSchema,
  CreateCourseAcademicYearSchema,
  CreateCourseCurriculumSemesterSchema,
  CreateCourseImageSchema,
  CreateCourseTrainingSchema,
  CreateDynamicCourseSchema,
  CreateDynamicSubjectSchema,
  CreateSubjectResourceSchema,
  ReorderAcademicItemsSchema,
  UpdateCollegeImageSchema,
  UpdateCourseAcademicYearSchema,
  UpdateCourseCurriculumSemesterSchema,
  UpdateCourseImageSchema,
  UpdateCourseTrainingSchema,
  UpdateDynamicCollegeSchema,
  UpdateDynamicCourseSchema,
  UpdateDynamicSubjectSchema,
  UpdateSubjectResourceSchema,
  type AcademicMediaUploadResponse,
} from "@ddr/contracts";
import type { StorageProvider } from "../adapters/types.ts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import type { RequestVariables } from "../middleware/request-id.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

function metaOf(c: {
  get: (k: "requestId") => string;
  req: { raw: { headers: Headers }; header: (n: string) => string | undefined };
}) {
  return {
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  };
}

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = issue.path.join(".") || "body";
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}

function safeFilename(name: string): string {
  const cleaned = name
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 100);
  return cleaned && cleaned.length > 0 ? cleaned : "file";
}

function isSafeAcademicKey(key: string): boolean {
  if (!key || !key.startsWith("academic/")) return false;
  if (key.includes("..") || key.includes("\\") || key.includes("\0")) return false;
  if (/^\/|\/\/|[^a-zA-Z0-9/._-]/.test(key)) return false;
  return true;
}

function matchesMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (mimeType === "application/pdf") {
    return (
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    );
  }
  return false;
}

type StorageResolver = (
  env: Record<string, unknown>,
  bindings: WorkerBindings,
) => StorageProvider;

/**
 * Super Admin Dynamic Academic Content Management Router.
 * Mounted at `/api/v1/admin/academic-content`.
 * Strictly restricted to `super_admin` across all routes.
 */
export function createAdminDynamicAcademicRouter(
  databaseService: DatabaseService,
  resolveStorage: StorageResolver,
) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService));
  router.use("*", requireRoles("super_admin"));

  // ==========================================================================
  // Media Upload & Admin Preview (JPEG/PNG/WebP <= 5MB, PDF <= 10MB)
  // ==========================================================================
  router.post("/media/upload", async (c) => {
    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Expected multipart/form-data upload.");
    }

    const file = form.get("file");
    const rawPurpose = String(form.get("purpose") ?? "college_gallery");
    const purposeParsed = AcademicMediaPurposeSchema.safeParse(rawPurpose);
    if (!purposeParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid upload purpose.");
    }
    if (!(file instanceof File)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Missing file field in upload.");
    }

    const mimeType = (file.type || "").toLowerCase().trim();
    const isPdf = (ACADEMIC_PDF_MIME_TYPES as readonly string[]).includes(mimeType);
    const isImage = (ACADEMIC_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
    const purpose = purposeParsed.data;

    const pdfAllowedPurposes = new Set(["course_syllabus", "subject_syllabus", "subject_resource"]);
    const imageOnlyPurposes = new Set([
      "college_logo",
      "college_cover",
      "college_gallery",
      "course_cover",
      "course_gallery",
    ]);

    if (!isPdf && !isImage) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "Only JPEG, PNG, WebP images and PDF documents are allowed.",
      );
    }
    if (imageOnlyPurposes.has(purpose) && !isImage) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Only JPEG, PNG, or WebP images are allowed for this slot.");
    }
    if (purpose === "course_syllabus" || purpose === "subject_syllabus") {
      if (!isPdf) {
        return errorResponse(c, 400, "VALIDATION_ERROR", "Only PDF documents are allowed for syllabus uploads.");
      }
    }
    if (pdfAllowedPurposes.has(purpose) && !isPdf && !isImage) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Unsupported resource file type.");
    }

    const maxBytes = isPdf ? ACADEMIC_MEDIA_MAX_PDF_BYTES : ACADEMIC_MEDIA_MAX_IMAGE_BYTES;
    if (file.size <= 0 || file.size > maxBytes) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        isPdf
          ? "PDF file must be between 1 byte and 10 MB."
          : "Image file must be between 1 byte and 5 MB.",
      );
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (!matchesMagicBytes(bytes, mimeType)) {
      return errorResponse(
        c,
        400,
        "VALIDATION_ERROR",
        "File content signature does not match the declared file type.",
      );
    }

    const cleanedName = safeFilename(file.name);
    const storageKey = `academic/${purpose}/${crypto.randomUUID()}-${cleanedName}`;
    const storage = resolveStorage(c.env ?? {}, c.env ?? {});
    const stored = await storage.put(storageKey, bytes, mimeType);

    const payload: AcademicMediaUploadResponse = {
      storageKey: stored.key,
      publicPath: `/api/v1/public/academic/media/${stored.key}`,
      adminPreviewPath: `/api/v1/admin/academic-content/media/${stored.key}`,
      mimeType,
      fileSizeBytes: stored.sizeBytes,
      storageMode: stored.storageMode,
      originalFilename: cleanedName,
    };
    return okResponse(c, payload, 201);
  });

  router.get("/media/:key{.+}", async (c) => {
    const rawKey = decodeURIComponent(c.req.param("key") ?? "");
    if (!isSafeAcademicKey(rawKey)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid media key.");
    }
    const storage = resolveStorage(c.env ?? {}, c.env ?? {});
    const obj = await storage.get(rawKey);
    if (!obj) {
      return errorResponse(c, 404, "NOT_FOUND", "Media file not found.");
    }
    return new Response(obj.body, {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
      },
    });
  });

  // ==========================================================================
  // Colleges
  // ==========================================================================
  router.get("/colleges", async (c) => {
    const includeArchived = c.req.query("includeArchived") === "true";
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listColleges(includeArchived),
    );
    return okResponse(c, items, 200);
  });

  router.get("/colleges/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college ID.");
    const env = loadServerEnv(c.env ?? {});
    const item = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCollegeById(id),
    );
    if (!item) return errorResponse(c, 404, "NOT_FOUND", "College not found.");
    return okResponse(c, item, 200);
  });

  router.patch("/colleges/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateDynamicCollegeSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCollege(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.get("/colleges/:id/dependencies", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college ID.");
    const env = loadServerEnv(c.env ?? {});
    const deps = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCollegeDependencies(id),
    );
    return okResponse(c, deps, 200);
  });

  router.post("/colleges/:id/archive", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college ID.");
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.archiveCollege(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.post("/colleges/:id/restore", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college ID.");
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.restoreCollege(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  // ==========================================================================
  // College Images
  // ==========================================================================
  router.get("/college-images", async (c) => {
    const collegeId = c.req.query("collegeId");
    if (collegeId && !UUID_RE.test(collegeId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeId.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCollegeImages(collegeId || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.post("/college-images", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateCollegeImageSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image metadata.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCollegeImage(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/college-images/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCollegeImages(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/college-images/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCollegeImageSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image metadata.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCollegeImage(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/college-images/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image ID.");
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCollegeImage(id, c.get("authUser"), metaOf(c)),
    );
    if (result.storageKey && isSafeAcademicKey(result.storageKey)) {
      const storage = resolveStorage(c.env ?? {}, c.env ?? {});
      await storage.delete(result.storageKey).catch(() => {});
    }
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Courses
  // ==========================================================================
  router.get("/courses", async (c) => {
    const collegeId = c.req.query("collegeId");
    const statusRaw = c.req.query("status");
    const verRaw = c.req.query("verificationStatus");
    const search = c.req.query("search");
    const includeArchived = c.req.query("includeArchived") === "true";

    if (collegeId && !UUID_RE.test(collegeId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeId.");
    }
    const statusParsed = statusRaw ? AcademicEntityStatusSchema.safeParse(statusRaw) : null;
    if (statusParsed && !statusParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status filter.");
    }
    const verParsed = verRaw ? CourseVerificationStatusSchema.safeParse(verRaw) : null;
    if (verParsed && !verParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid verificationStatus filter.");
    }

    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCourses({
        collegeId: collegeId || undefined,
        status: statusParsed?.success ? statusParsed.data : undefined,
        verificationStatus: verParsed?.success ? verParsed.data : undefined,
        search: search || undefined,
        includeArchived,
      }),
    );
    return okResponse(c, items, 200);
  });

  router.get("/courses/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    const env = loadServerEnv(c.env ?? {});
    const item = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCourseById(id),
    );
    if (!item) return errorResponse(c, 404, "NOT_FOUND", "Course not found.");
    return okResponse(c, item, 200);
  });

  router.post("/courses", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateDynamicCourseSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCourse(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/courses/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCourses(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/courses/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateDynamicCourseSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCourse(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.get("/courses/:id/dependencies", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    const env = loadServerEnv(c.env ?? {});
    const deps = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCourseDependencies(id),
    );
    return okResponse(c, deps, 200);
  });

  router.post("/courses/:id/archive", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.archiveCourse(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.post("/courses/:id/restore", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.restoreCourse(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/courses/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course ID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCourse(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Course Images
  // ==========================================================================
  router.get("/course-images", async (c) => {
    const courseId = c.req.query("courseId");
    if (courseId && !UUID_RE.test(courseId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCourseImages(courseId || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.post("/course-images", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateCourseImageSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image metadata.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCourseImage(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/course-images/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCourseImages(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/course-images/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCourseImageSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image metadata.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCourseImage(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/course-images/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid image ID.");
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCourseImage(id, c.get("authUser"), metaOf(c)),
    );
    if (result.storageKey && isSafeAcademicKey(result.storageKey)) {
      const storage = resolveStorage(c.env ?? {}, c.env ?? {});
      await storage.delete(result.storageKey).catch(() => {});
    }
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Course Curriculum Academic Years
  // ==========================================================================
  router.get("/curriculum-years", async (c) => {
    const courseId = c.req.query("courseId");
    if (courseId && !UUID_RE.test(courseId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCourseAcademicYears(courseId || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.post("/curriculum-years", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateCourseAcademicYearSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCourseAcademicYear(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/curriculum-years/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCourseAcademicYears(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/curriculum-years/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid year ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCourseAcademicYearSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCourseAcademicYear(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.get("/curriculum-years/:id/dependencies", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid year ID.");
    const env = loadServerEnv(c.env ?? {});
    const deps = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCourseAcademicYearDependencies(id),
    );
    return okResponse(c, deps, 200);
  });

  router.delete("/curriculum-years/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid year ID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCourseAcademicYear(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Course Curriculum Semesters
  // ==========================================================================
  router.get("/curriculum-semesters", async (c) => {
    const courseId = c.req.query("courseId");
    const academicYearId = c.req.query("academicYearId");
    if (courseId && !UUID_RE.test(courseId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    }
    if (academicYearId && !UUID_RE.test(academicYearId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academicYearId.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCourseCurriculumSemesters(
        courseId || undefined,
        academicYearId || undefined,
      ),
    );
    return okResponse(c, items, 200);
  });

  router.post("/curriculum-semesters", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateCourseCurriculumSemesterSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCourseCurriculumSemester(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/curriculum-semesters/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCourseCurriculumSemesters(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/curriculum-semesters/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCourseCurriculumSemesterSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCourseCurriculumSemester(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.get("/curriculum-semesters/:id/dependencies", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester ID.");
    const env = loadServerEnv(c.env ?? {});
    const deps = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getCurriculumSemesterDependencies(id),
    );
    return okResponse(c, deps, 200);
  });

  router.delete("/curriculum-semesters/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester ID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCourseCurriculumSemester(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Subjects (Extended)
  // ==========================================================================
  router.get("/subjects", async (c) => {
    const courseId = c.req.query("courseId");
    const courseAcademicYearId = c.req.query("courseAcademicYearId");
    const curriculumSemesterId = c.req.query("curriculumSemesterId");
    const statusRaw = c.req.query("status");
    if (courseId && !UUID_RE.test(courseId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    if (courseAcademicYearId && !UUID_RE.test(courseAcademicYearId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseAcademicYearId.");
    }
    if (curriculumSemesterId && !UUID_RE.test(curriculumSemesterId)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid curriculumSemesterId.");
    }
    const statusParsed = statusRaw ? AcademicEntityStatusSchema.safeParse(statusRaw) : null;
    if (statusParsed && !statusParsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid status filter.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listSubjects({
        courseId: courseId || undefined,
        courseAcademicYearId: courseAcademicYearId || undefined,
        curriculumSemesterId: curriculumSemesterId || undefined,
        status: statusParsed?.success ? statusParsed.data : undefined,
      }),
    );
    return okResponse(c, items, 200);
  });

  router.post("/subjects", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateDynamicSubjectSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createSubject(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/subjects/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderSubjects(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/subjects/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateDynamicSubjectSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateSubject(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.get("/subjects/:id/dependencies", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject ID.");
    const env = loadServerEnv(c.env ?? {});
    const deps = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getSubjectDependencies(id),
    );
    return okResponse(c, deps, 200);
  });

  router.delete("/subjects/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject ID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteSubject(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Course Training & Internship
  // ==========================================================================
  router.get("/training", async (c) => {
    const courseId = c.req.query("courseId");
    if (courseId && !UUID_RE.test(courseId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listCourseTraining(courseId || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.post("/training", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateCourseTrainingSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid training details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createCourseTraining(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/training/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderCourseTraining(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/training/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid training ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateCourseTrainingSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid training details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateCourseTraining(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/training/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid training ID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteCourseTraining(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true }, 200);
  });

  // ==========================================================================
  // Subject Resources
  // ==========================================================================
  router.get("/subject-resources", async (c) => {
    const subjectId = c.req.query("subjectId");
    const courseId = c.req.query("courseId");
    if (subjectId && !UUID_RE.test(subjectId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subjectId.");
    if (courseId && !UUID_RE.test(courseId)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid courseId.");
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listSubjectResources(subjectId || undefined, courseId || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.post("/subject-resources", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = CreateSubjectResourceSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid resource details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.createSubjectResource(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.post("/subject-resources/reorder", async (c) => {
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = ReorderAcademicItemsSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid reorder payload.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.reorderSubjectResources(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { reordered: parsed.data.items.length }, 200);
  });

  router.patch("/subject-resources/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid resource ID.");
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON."); }
    const parsed = UpdateSubjectResourceSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid resource details.", fieldErrors(parsed.error));
    }
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.updateSubjectResource(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/subject-resources/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid resource ID.");
    const env = loadServerEnv(c.env ?? {});
    const result = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.deleteSubjectResource(id, c.get("authUser"), metaOf(c)),
    );
    if (result.storageKey && isSafeAcademicKey(result.storageKey)) {
      const storage = resolveStorage(c.env ?? {}, c.env ?? {});
      await storage.delete(result.storageKey).catch(() => {});
    }
    return okResponse(c, { deleted: true }, 200);
  });

  return router;
}

/**
 * Public Dynamic Academic Read-Only Router.
 * Mounted at `/api/v1/public/academic`.
 * Strictly exposes published, non-archived colleges/courses/subjects/resources only.
 * Public media serving blocks feedback/, draft/, unpublished/, and path-traversal keys.
 */
export function createPublicDynamicAcademicRouter(
  databaseService: DatabaseService,
  resolveStorage: StorageResolver,
) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: RequestVariables }>();

  router.get("/colleges", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listPublicColleges(),
    );
    return okResponse(c, items, 200);
  });

  router.get("/colleges/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (!SLUG_RE.test(slug)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college slug.");
    }
    const env = loadServerEnv(c.env ?? {});
    const item = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getPublicCollegeDetail(slug),
    );
    if (!item) return errorResponse(c, 404, "NOT_FOUND", "College not found.");
    return okResponse(c, item, 200);
  });

  router.get("/courses", async (c) => {
    const collegeSlug = c.req.query("collegeSlug");
    if (collegeSlug && !SLUG_RE.test(collegeSlug)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid collegeSlug.");
    }
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.listPublicCourses(collegeSlug || undefined),
    );
    return okResponse(c, items, 200);
  });

  router.get("/courses/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (!SLUG_RE.test(slug)) {
      return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course slug.");
    }
    const env = loadServerEnv(c.env ?? {});
    const item = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.getPublicCourseDetail(slug),
    );
    if (!item) return errorResponse(c, 404, "NOT_FOUND", "Course not found.");
    return okResponse(c, item, 200);
  });

  router.get("/media/:key{.+}", async (c) => {
    const rawKey = decodeURIComponent(c.req.param("key") ?? "");
    if (!isSafeAcademicKey(rawKey)) {
      return errorResponse(c, 404, "NOT_FOUND", "Media not found.");
    }
    const env = loadServerEnv(c.env ?? {});
    const allowed = await withRepos(databaseService, env, c.env ?? {}, ({ dynamicAcademicRepo }) =>
      dynamicAcademicRepo.isStorageKeyPubliclyAccessible(rawKey),
    );
    if (!allowed) {
      return errorResponse(c, 404, "NOT_FOUND", "Media not found.");
    }
    const storage = resolveStorage(c.env ?? {}, c.env ?? {});
    const obj = await storage.get(rawKey);
    if (!obj) {
      return errorResponse(c, 404, "NOT_FOUND", "Media not found.");
    }
    return new Response(obj.body, {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=300",
      },
    });
  });

  return router;
}
