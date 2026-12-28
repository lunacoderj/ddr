import {
  AcademicDomainError,
  AdministrationDomainError,
  AttendanceWorkflowError,
  AuthV2DomainError,
  ConfigDomainError,
  DynamicAcademicDomainError,
  FacultyDomainError,
  FeedbackDomainError,
  ImportDomainError,
  LeadershipDomainError,
  StudentDomainError,
  createDb,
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
  type AcademicRepository,
  type AdminRepository,
  type AdministrationRepository,
  type AttendanceWorkflowRepository,
  type AuthRepository,
  type AuthV2Repository,
  type ConfigRepository,
  type DynamicAcademicRepository,
  type FacultyRepository,
  type FeedbackRepository,
  type ImportRepository,
  type LeadershipRepository,
  type NotificationRepository,
  type PublicRepository,
  type RbacRepository,
  type StudentRepository,
} from "@ddr/db";
import type { ServerEnv } from "@ddr/contracts";
import type { WorkerBindings } from "../config/env.ts";
import { ApiError } from "../middleware/error-handler.ts";

export interface RepositoryBundle {
  publicRepo: PublicRepository;
  authRepo: AuthRepository;
  authV2Repo: AuthV2Repository;
  rbacRepo: RbacRepository;
  adminRepo: AdminRepository;
  administrationRepo: AdministrationRepository;
  academicRepo: AcademicRepository;
  dynamicAcademicRepo: DynamicAcademicRepository;
  studentRepo: StudentRepository;
  facultyRepo: FacultyRepository;
  leadershipRepo: LeadershipRepository;
  configRepo: ConfigRepository;
  importRepo: ImportRepository;
  feedbackRepo: FeedbackRepository;
  attendanceWorkflowRepo: AttendanceWorkflowRepository;
  notificationRepo: NotificationRepository;
}

export type DatabaseResolution =
  | { status: "connected"; repository: PublicRepository; repos: RepositoryBundle; close: () => Promise<void> }
  | { status: "unconfigured"; repository: null; repos: null; close: () => Promise<void> }
  | { status: "unavailable"; repository: null; repos: null; close: () => Promise<void> };

export interface DatabaseService {
  resolve(env: ServerEnv, bindings: WorkerBindings): DatabaseResolution;
}

export interface InjectedRepositories {
  publicRepo?: PublicRepository;
  authRepo?: AuthRepository;
  authV2Repo?: AuthV2Repository;
  rbacRepo?: RbacRepository;
  adminRepo?: AdminRepository;
  administrationRepo?: AdministrationRepository;
  academicRepo?: AcademicRepository;
  dynamicAcademicRepo?: DynamicAcademicRepository;
  studentRepo?: StudentRepository;
  facultyRepo?: FacultyRepository;
  leadershipRepo?: LeadershipRepository;
  configRepo?: ConfigRepository;
  importRepo?: ImportRepository;
  feedbackRepo?: FeedbackRepository;
  attendanceWorkflowRepo?: AttendanceWorkflowRepository;
  notificationRepo?: NotificationRepository;
}

/**
 * Resolves database repositories from:
 *   1. Explicitly injected repositories (PGlite tests),
 *   2. Cloudflare Hyperdrive binding (`bindings.HYPERDRIVE.connectionString`), or
 *   3. `env.DATABASE_URL` via `@ddr/db` (`drizzle-orm/node-postgres`).
 *
 * Returns an honest `unconfigured` status when no database connection string is supplied.
 */
export function createDatabaseService(
  injected?: PublicRepository | InjectedRepositories,
): DatabaseService {
  if (injected) {
    const isRepo = typeof (injected as PublicRepository).probeHealth === "function";
    const publicRepo = isRepo
      ? (injected as PublicRepository)
      : (injected as InjectedRepositories).publicRepo;
    const authRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).authRepo;
    const authV2Repo = isRepo
      ? undefined
      : (injected as InjectedRepositories).authV2Repo;
    const rbacRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).rbacRepo;
    const adminRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).adminRepo;
    const administrationRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).administrationRepo;
    const academicRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).academicRepo;
    const dynamicAcademicRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).dynamicAcademicRepo;
    const studentRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).studentRepo;
    const facultyRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).facultyRepo;
    const leadershipRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).leadershipRepo;
    const configRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).configRepo;
    const importRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).importRepo;
    const feedbackRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).feedbackRepo;
    const attendanceWorkflowRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).attendanceWorkflowRepo;
    const notificationRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).notificationRepo;

    if (publicRepo) {
      return {
        resolve() {
          return {
            status: "connected",
            repository: publicRepo,
            repos: {
              publicRepo,
              authRepo: authRepo as AuthRepository,
              authV2Repo: authV2Repo as AuthV2Repository,
              rbacRepo: rbacRepo as RbacRepository,
              adminRepo: adminRepo as AdminRepository,
              administrationRepo: administrationRepo as AdministrationRepository,
              academicRepo: academicRepo as AcademicRepository,
              dynamicAcademicRepo: dynamicAcademicRepo as DynamicAcademicRepository,
              studentRepo: studentRepo as StudentRepository,
              facultyRepo: facultyRepo as FacultyRepository,
              leadershipRepo: leadershipRepo as LeadershipRepository,
              configRepo: configRepo as ConfigRepository,
              importRepo: importRepo as ImportRepository,
              feedbackRepo: feedbackRepo as FeedbackRepository,
              attendanceWorkflowRepo: attendanceWorkflowRepo as AttendanceWorkflowRepository,
              notificationRepo: notificationRepo as NotificationRepository,
            },
            close: async () => {},
          };
        },
      };
    }
  }

  return {
    resolve(env, bindings) {
      const connectionString =
        bindings.HYPERDRIVE?.connectionString?.trim() || env.DATABASE_URL?.trim();

      if (!connectionString) {
        return {
          status: "unconfigured",
          repository: null,
          repos: null,
          close: async () => {},
        };
      }

      try {
        const handle = createDb(connectionString, { maxConnections: 5 });
        const publicRepo = createDrizzlePublicRepository(handle.db);
        const authRepo = createDrizzleAuthRepository(handle.db);
        const authV2Repo = createDrizzleAuthV2Repository(handle.db);
        const rbacRepo = createDrizzleRbacRepository(handle.db);
        const adminRepo = createDrizzleAdminRepository(handle.db);
        const administrationRepo = createDrizzleAdministrationRepository(handle.db);
        const academicRepo = createDrizzleAcademicRepository(handle.db);
        const dynamicAcademicRepo = createDrizzleDynamicAcademicRepository(handle.db);
        const studentRepo = createDrizzleStudentRepository(handle.db);
        const facultyRepo = createDrizzleFacultyRepository(handle.db);
        const leadershipRepo = createDrizzleLeadershipRepository(handle.db);
        const configRepo = createDrizzleConfigRepository(handle.db);
        const importRepo = createDrizzleImportRepository(handle.db);
        const feedbackRepo = createDrizzleFeedbackRepository(handle.db);
        const attendanceWorkflowRepo = createDrizzleAttendanceWorkflowRepository(handle.db);
        const notificationRepo = createDrizzleNotificationRepository(handle.db);
        return {
          status: "connected",
          repository: publicRepo,
          repos: { publicRepo, authRepo, authV2Repo, rbacRepo, adminRepo, administrationRepo, academicRepo, dynamicAcademicRepo, studentRepo, facultyRepo, leadershipRepo, configRepo, importRepo, feedbackRepo, attendanceWorkflowRepo, notificationRepo },
          close: handle.close,
        };
      } catch {
        return {
          status: "unavailable",
          repository: null,
          repos: null,
          close: async () => {},
        };
      }
    },
  };
}

export async function withRepository<T>(
  service: DatabaseService,
  env: ServerEnv,
  bindings: WorkerBindings,
  operation: (repo: PublicRepository) => Promise<T>,
): Promise<T> {
  return withRepos(service, env, bindings, (repos) => operation(repos.publicRepo));
}

function extractPgErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null;
  const candidate = err as { code?: unknown; cause?: unknown };
  if (typeof candidate.code === "string" && candidate.code.length > 0) {
    return candidate.code;
  }
  if (candidate.cause && typeof candidate.cause === "object") {
    const nested = candidate.cause as { code?: unknown };
    if (typeof nested.code === "string" && nested.code.length > 0) {
      return nested.code;
    }
  }
  return null;
}

/**
 * Maps known domain errors and PostgreSQL SQLSTATE codes to safe HTTP ApiErrors.
 * NEVER exposes SQL statements, credentials, internal names, or raw PII values.
 */
export function mapDatabaseError(err: unknown): ApiError | null {
  if (err instanceof ApiError) return err;

  if (err instanceof DynamicAcademicDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT" || err.code === "HAS_DEPENDENTS") {
      const details = err.details
        ? Object.fromEntries(Object.entries(err.details).map(([k, v]) => [k, String(v)]))
        : undefined;
      return new ApiError(409, "CONFLICT", err.message, details);
    }
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof AcademicDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT" || err.code === "HAS_DEPENDENTS") {
      return new ApiError(409, "CONFLICT", err.message);
    }
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof AdministrationDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof AuthV2DomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    if (err.code === "UNAUTHORIZED") return new ApiError(401, "UNAUTHORIZED", err.message);
    if (err.code === "RATE_LIMITED") return new ApiError(429, "RATE_LIMITED", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof FeedbackDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof AttendanceWorkflowError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof StudentDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof FacultyDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof LeadershipDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof ConfigDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT" || err.code === "HAS_DEPENDENTS") {
      return new ApiError(409, "CONFLICT", err.message);
    }
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof ImportDomainError) {
    if (err.code === "NOT_FOUND") return new ApiError(404, "NOT_FOUND", err.message);
    if (err.code === "CONFLICT") return new ApiError(409, "CONFLICT", err.message);
    if (err.code === "FORBIDDEN") return new ApiError(403, "FORBIDDEN", err.message);
    return new ApiError(400, "VALIDATION_ERROR", err.message);
  }

  if (err instanceof Error) {
    if (err.message === "COLLEGE_NOT_FOUND") {
      return new ApiError(404, "NOT_FOUND", "Selected college was not found.");
    }
    if (err.message === "USER_NOT_FOUND") {
      return new ApiError(404, "NOT_FOUND", "Requested user account was not found.");
    }
  }

  const pgCode = extractPgErrorCode(err);
  if (pgCode === "23505") {
    return new ApiError(409, "CONFLICT", "A record with this unique identifier already exists.");
  }
  if (pgCode === "23503") {
    return new ApiError(400, "VALIDATION_ERROR", "A referenced institutional record does not exist.");
  }
  if (pgCode === "23514") {
    return new ApiError(400, "VALIDATION_ERROR", "Submitted values violate a database validation constraint.");
  }
  if (pgCode === "22P02") {
    return new ApiError(400, "VALIDATION_ERROR", "Invalid identifier or value format.");
  }

  return null;
}

export async function withRepos<T>(
  service: DatabaseService,
  env: ServerEnv,
  bindings: WorkerBindings,
  operation: (repos: RepositoryBundle) => Promise<T>,
): Promise<T> {
  const resolution = service.resolve(env, bindings);
  if (resolution.status !== "connected" || !resolution.repos) {
    throw new ApiError(
      503,
      "DATABASE_UNAVAILABLE",
      resolution.status === "unconfigured"
        ? "Database is not configured in this environment. No mock data or fake persistence is returned."
        : "Database connection is currently unavailable. Please try again shortly.",
    );
  }

  try {
    return await operation(resolution.repos);
  } catch (err) {
    const mapped = mapDatabaseError(err);
    if (mapped) {
      throw mapped;
    }
    throw new ApiError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database query could not be completed at this time.",
    );
  } finally {
    await resolution.close().catch(() => {});
  }
}
