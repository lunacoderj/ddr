import {
  createDb,
  createDrizzleAuthRepository,
  createDrizzlePublicRepository,
  createDrizzleRbacRepository,
  type AuthRepository,
  type PublicRepository,
  type RbacRepository,
} from "@ddr/db";
import type { ServerEnv } from "@ddr/contracts";
import type { WorkerBindings } from "../config/env.ts";
import { ApiError } from "../middleware/error-handler.ts";

export interface RepositoryBundle {
  publicRepo: PublicRepository;
  authRepo: AuthRepository;
  rbacRepo: RbacRepository;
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
  rbacRepo?: RbacRepository;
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
    const rbacRepo = isRepo
      ? undefined
      : (injected as InjectedRepositories).rbacRepo;

    if (publicRepo) {
      return {
        resolve() {
          return {
            status: "connected",
            repository: publicRepo,
            repos: {
              publicRepo,
              authRepo: authRepo as AuthRepository,
              rbacRepo: rbacRepo as RbacRepository,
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
        const rbacRepo = createDrizzleRbacRepository(handle.db);
        return {
          status: "connected",
          repository: publicRepo,
          repos: { publicRepo, authRepo, rbacRepo },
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
    if (err instanceof ApiError) {
      throw err;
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
