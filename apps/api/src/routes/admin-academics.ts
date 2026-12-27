import { Hono } from "hono";
import {
  AcademicYearListQuerySchema,
  ClassListQuerySchema,
  CollegeSlugSchema,
  CourseListQuerySchema,
  CreateAcademicProgramSchema,
  CreateAcademicYearSchema,
  CreateClassSchema,
  CreateCourseSchema,
  CreateDepartmentSchema,
  CreateSectionSchema,
  CreateSemesterSchema,
  CreateSubjectSchema,
  CreateSyllabusDocumentSchema,
  DepartmentListQuerySchema,
  ProgramListQuerySchema,
  SectionListQuerySchema,
  SemesterListQuerySchema,
  SubjectListQuerySchema,
  SyllabusListQuerySchema,
  UpdateAcademicProgramSchema,
  UpdateAcademicYearSchema,
  UpdateClassSchema,
  UpdateCollegeSchema,
  UpdateCourseSchema,
  UpdateDepartmentSchema,
  UpdateSectionSchema,
  UpdateSemesterSchema,
  UpdateSubjectSchema,
  UpdateSyllabusDocumentSchema,
} from "@ddr/contracts";
import { loadServerEnv, type WorkerBindings } from "../config/env.ts";
import { createRequireAuth, requireRoles, type AuthVariables } from "../middleware/auth.ts";
import { errorResponse, okResponse } from "../middleware/error-handler.ts";
import { withRepos, type DatabaseService } from "../services/database.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getClientIp(headers: Headers): string | null {
  return (
    headers.get("cf-connecting-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

function fieldErrors(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "body";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

async function readJson(c: { req: { json: () => Promise<unknown> } }) {
  try {
    return { ok: true as const, value: await c.req.json() };
  } catch {
    return { ok: false as const };
  }
}

/**
 * Super Admin Academic Management router mounted at `/api/v1/admin/academic`.
 * Strictly enforces authenticated `super_admin` access on every route.
 */
export function createAdminAcademicRouter(databaseService: DatabaseService) {
  const router = new Hono<{ Bindings: WorkerBindings; Variables: AuthVariables }>();
  router.use("*", createRequireAuth(databaseService), requireRoles("super_admin"));

  const metaOf = (c: { get: (k: "requestId") => string; req: { raw: { headers: Headers }; header: (n: string) => string | undefined } }) => ({
    requestId: c.get("requestId"),
    ipAddress: getClientIp(c.req.raw.headers),
    userAgent: c.req.header("user-agent") ?? null,
  });

  // --- Colleges ---
  router.get("/colleges", async (c) => {
    const env = loadServerEnv(c.env ?? {});
    const items = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.listColleges(),
    );
    return okResponse(c, items, 200);
  });

  router.patch("/colleges/:slug", async (c) => {
    const slugParsed = CollegeSlugSchema.safeParse(c.req.param("slug"));
    if (!slugParsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college slug.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Request body must be valid JSON.");
    const parsed = UpdateCollegeSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid college fields.", fieldErrors(parsed.error));

    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateCollege(slugParsed.data, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  // --- Departments ---
  router.get("/departments", async (c) => {
    const q = DepartmentListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listDepartments(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/departments", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateDepartmentSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid department fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createDepartment(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/departments/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid department UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateDepartmentSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid department fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateDepartment(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/departments/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid department UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteDepartment(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Academic Programs ---
  router.get("/programs", async (c) => {
    const q = ProgramListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listPrograms(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/programs", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateAcademicProgramSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid program fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createProgram(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/programs/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid program UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateAcademicProgramSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid program fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateProgram(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/programs/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid program UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteProgram(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Courses ---
  router.get("/courses", async (c) => {
    const q = CourseListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listCourses(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/courses", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateCourseSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createCourse(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/courses/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateCourseSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateCourse(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/courses/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid course UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteCourse(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Academic Years ---
  router.get("/academic-years", async (c) => {
    const q = AcademicYearListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listAcademicYears(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/academic-years", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateAcademicYearSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createAcademicYear(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/academic-years/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateAcademicYearSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateAcademicYear(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.post("/academic-years/:id/set-current", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year UUID.");
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.setCurrentAcademicYear(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/academic-years/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid academic year UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteAcademicYear(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Semesters ---
  router.get("/semesters", async (c) => {
    const q = SemesterListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listSemesters(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/semesters", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateSemesterSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createSemester(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/semesters/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateSemesterSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateSemester(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/semesters/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid semester UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteSemester(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Subjects ---
  router.get("/subjects", async (c) => {
    const q = SubjectListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listSubjects(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/subjects", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateSubjectSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createSubject(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/subjects/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateSubjectSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateSubject(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/subjects/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid subject UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteSubject(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Classes ---
  router.get("/classes", async (c) => {
    const q = ClassListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listClasses(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/classes", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateClassSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid class fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createClass(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/classes/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid class UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateClassSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid class fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateClass(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/classes/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid class UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteClass(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Sections ---
  router.get("/sections", async (c) => {
    const q = SectionListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listSections(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/sections", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateSectionSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid section fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createSection(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/sections/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid section UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateSectionSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid section fields.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateSection(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/sections/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid section UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteSection(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  // --- Syllabus Documents (metadata & storage key boundary only) ---
  router.get("/syllabus-documents", async (c) => {
    const q = SyllabusListQuerySchema.safeParse(c.req.query());
    if (!q.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid query parameters.", fieldErrors(q.error));
    const env = loadServerEnv(c.env ?? {});
    const page = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) => academicRepo.listSyllabusDocuments(q.data));
    return okResponse(c, page.items, 200, { page: page.page, limit: page.limit, total: page.total, hasMore: page.hasMore });
  });

  router.post("/syllabus-documents", async (c) => {
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = CreateSyllabusDocumentSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid syllabus metadata.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const created = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.createSyllabusDocument(parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, created, 201);
  });

  router.patch("/syllabus-documents/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid syllabus document UUID.");
    const json = await readJson(c);
    if (!json.ok) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid JSON.");
    const parsed = UpdateSyllabusDocumentSchema.safeParse(json.value);
    if (!parsed.success) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid syllabus metadata.", fieldErrors(parsed.error));
    const env = loadServerEnv(c.env ?? {});
    const updated = await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.updateSyllabusDocument(id, parsed.data, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, updated, 200);
  });

  router.delete("/syllabus-documents/:id", async (c) => {
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return errorResponse(c, 400, "VALIDATION_ERROR", "Invalid syllabus document UUID.");
    const env = loadServerEnv(c.env ?? {});
    await withRepos(databaseService, env, c.env ?? {}, ({ academicRepo }) =>
      academicRepo.deleteSyllabusDocument(id, c.get("authUser"), metaOf(c)),
    );
    return okResponse(c, { deleted: true as const, id }, 200);
  });

  return router;
}
