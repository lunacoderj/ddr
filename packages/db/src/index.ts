export const DB_SCHEMA_STATUS = "phase-5-ready" as const;

export * from "./schema/index.ts";
export { createDb, type DdrDatabase, type DdrDbHandle } from "./client.ts";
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
