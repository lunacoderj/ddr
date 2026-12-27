export const DB_SCHEMA_STATUS = "phase-6-stage-9-ready" as const;

export * from "./schema/index.ts";
export { createDb, type DdrDatabase, type DdrDbHandle } from "./client.ts";
export {
  AcademicDomainError,
  createDrizzleAcademicRepository,
  type AcademicRepository,
} from "./repositories/academic-repository.ts";
export {
  AdministrationDomainError,
  classifyAuditModule,
  classifyAuditOutcome,
  createDrizzleAdministrationRepository,
  maskEmail,
  maskMobile,
  redactAuditPayload,
  type AdministrationRepository,
  type RuntimePostureInfo,
} from "./repositories/administration-repository.ts";
export {
  createDrizzleAdminRepository,
  type AdminRepository,
} from "./repositories/admin-repository.ts";
export {
  ConfigDomainError,
  createDrizzleConfigRepository,
  type ConfigRepository,
} from "./repositories/config-repository.ts";
export {
  ImportDomainError,
  createDrizzleImportRepository,
  type ImportErrorExportRow,
  type ImportRepository,
} from "./repositories/import-repository.ts";
export {
  LeadershipDomainError,
  createDrizzleLeadershipRepository,
  type LeadershipRepository,
} from "./repositories/leadership-repository.ts";
export {
  FacultyDomainError,
  createDrizzleFacultyRepository,
  type FacultyRepository,
} from "./repositories/faculty-repository.ts";
export {
  StudentDomainError,
  createDrizzleStudentRepository,
  type StudentRepository,
} from "./repositories/student-repository.ts";
export {
  createDrizzlePublicRepository,
  type CreateEnquiryContext,
  type CreateEnquiryOutcome,
  type PaginatedResult,
  type PublicRepository,
} from "./repositories/public-repository.ts";
export {
  createDrizzleAuthRepository,
  type AuthRepository,
  type RequestMeta,
  type StoredOtpChallenge,
} from "./repositories/auth-repository.ts";
export {
  createDrizzleRbacRepository,
  type RbacRepository,
} from "./repositories/rbac-repository.ts";
