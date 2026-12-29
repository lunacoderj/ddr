import { ApiClientError, createApiClient } from "@ddr/api-client";
import {
  AdmissionEnquirySchema,
  COLLEGE_LABELS,
  type AdmissionEnquiryInput,
  type CollegeSlug,
  type PublicCollege,
  type PublicCourse,
  type PublicDynamicCollegeDetail,
  type PublicDynamicCollegeSummary,
  type PublicDynamicCourseDetail,
  type PublicDynamicCourseSummary,
  type PublicEvent,
  type PublicFacility,
  type PublicFacultyFilterQuery,
  type PublicFacultyMember,
  type PublicGalleryItem,
  type PublicNotice,
} from "@ddr/contracts";
import { mobileConfig, type MobileConfig } from "./config.ts";
import {
  getPublicCollegeBySlug,
  getPublicColleges,
  getPublicCourseBySlug,
  getPublicCourses,
  getPublicEvents,
  getPublicFacilities,
  getPublicFaculty,
  getPublicGallery,
  getPublicNotices,
} from "./public-data.ts";

/**
 * Shared public API integration layer for `@ddr/mobile`.
 * Reuses `@ddr/api-client` and `@ddr/contracts` — zero duplicated HTTP logic
 * and zero fabricated mock responses when the backend is configured.
 *
 * Known backend gaps (explicitly NOT invented):
 * - No `GET /api/v1/public/facilities` route exists yet.
 * - No `GET /api/v1/public/gallery` route exists yet (college & course galleries
 *   are returned by `/api/v1/public/academic/colleges/:slug` and `/courses/:slug`).
 */

export interface FacultyFilterOptions {
  courses: Array<{ id: string; title: string; collegeSlug: CollegeSlug }>;
  academicYears: Array<{ id: string; label: string }>;
  subjects: Array<{ id: string; title: string; code: string; courseId: string }>;
}

export type EnquirySubmissionResult =
  | {
      ok: true;
      mode: "dev_only" | "backend";
      persisted: boolean;
      referenceId: string;
      message: string;
    }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
      isOffline?: boolean;
    };

function createClient(config: MobileConfig) {
  if (!config.apiBaseUrl) return null;
  return createApiClient({
    baseUrl: config.apiBaseUrl,
    timeoutMs: config.apiTimeoutMs,
  });
}

function getFieldErrors(error: { issues: Array<{ path: (string | number)[]; message: string }> }) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

function generateDevReferenceId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `DEV-MOB-${rand}`;
}

/**
 * Resolves relative `/api/v1/...` media paths against the configured API base URL
 * and rejects unsafe URL schemes (`javascript:`, `data:`, `file:`, etc.).
 */
export function resolveMediaUrl(
  url: string | null | undefined,
  apiBaseUrl: string | null = mobileConfig.apiBaseUrl,
): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    if (!apiBaseUrl) return null;
    const base = apiBaseUrl.replace(/\/+$/, "");
    return `${base}${trimmed}`;
  }
  return null;
}

/**
 * Validates that a URL is safe to open externally via `Linking.openURL`.
 */
export function isSafeExternalUrl(url: string | null | undefined): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return false;
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

export function extractApiErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `Service returned status ${err.status}. Please try again later.`;
  }
  if (err instanceof Error && err.name === "AbortError") {
    return "The request timed out. Please check your connection and retry.";
  }
  return "Unable to reach the campus service right now. Please try again later.";
}

export function createPublicApi(config: MobileConfig = mobileConfig) {
  const client = createClient(config);

  return {
    isBackendConfigured: config.isBackendConfigured,
    isDevelopment: config.isDevelopment,
    apiBaseUrl: config.apiBaseUrl,

    resolveMediaUrl: (url: string | null | undefined) => resolveMediaUrl(url, config.apiBaseUrl),

    async fetchColleges(): Promise<PublicCollege[]> {
      if (!client) return getPublicColleges();
      const res = await client.publicColleges();
      return res.data;
    },

    async fetchCollegeBySlug(slug: string): Promise<PublicCollege | null> {
      if (!client) return getPublicCollegeBySlug(slug);
      const res = await client.publicCollegeBySlug(slug);
      return res.data;
    },

    async fetchCourses(collegeSlug?: CollegeSlug): Promise<PublicCourse[]> {
      if (!client) return getPublicCourses(collegeSlug);
      const res = await client.publicCourses({ collegeSlug });
      return res.data;
    },

    async fetchCourseBySlug(slug: string): Promise<PublicCourse | null> {
      if (!client) return getPublicCourseBySlug(slug);
      const res = await client.publicCourseBySlug(slug);
      return res.data;
    },

    async fetchFaculty(
      params?: Partial<PublicFacultyFilterQuery>,
    ): Promise<PublicFacultyMember[]> {
      if (!client) return getPublicFaculty(params?.collegeSlug);
      const res = await client.publicFaculty({
        collegeSlug: params?.collegeSlug,
        courseId: params?.courseId,
        academicYearId: params?.academicYearId,
        subjectId: params?.subjectId,
        search: params?.search?.trim() || undefined,
        page: params?.page ?? 1,
        limit: params?.limit ?? 50,
      });
      return res.data;
    },

    async fetchFacultyFilterOptions(
      collegeSlug?: CollegeSlug,
    ): Promise<FacultyFilterOptions> {
      if (!client) {
        return { courses: [], academicYears: [], subjects: [] };
      }
      const res = await client.publicFacultyFilterOptions(collegeSlug);
      return res.data;
    },

    /** No public facilities API endpoint exists yet in `apps/api/src/routes/public.ts`. */
    async fetchFacilities(collegeSlug?: CollegeSlug): Promise<PublicFacility[]> {
      return getPublicFacilities(collegeSlug);
    },

    async fetchNotices(params?: {
      collegeSlug?: CollegeSlug;
      search?: string;
      page?: number;
      limit?: number;
    }): Promise<PublicNotice[]> {
      if (!client) return getPublicNotices(params?.collegeSlug);
      const res = await client.publicNotices({
        collegeSlug: params?.collegeSlug,
        search: params?.search?.trim() || undefined,
        page: params?.page ?? 1,
        limit: params?.limit ?? 50,
      });
      return res.data;
    },

    async fetchEvents(params?: {
      collegeSlug?: CollegeSlug;
      kind?: "all" | "event" | "achievement";
      search?: string;
      page?: number;
      limit?: number;
    }): Promise<PublicEvent[]> {
      if (!client) return getPublicEvents(params?.collegeSlug);
      const res = await client.publicEvents({
        collegeSlug: params?.collegeSlug,
        kind: params?.kind,
        search: params?.search?.trim() || undefined,
        page: params?.page ?? 1,
        limit: params?.limit ?? 50,
      });
      return res.data;
    },

    /** No standalone public gallery endpoint exists yet; use dynamic college/course details. */
    async fetchGallery(collegeSlug?: CollegeSlug): Promise<PublicGalleryItem[]> {
      return getPublicGallery(collegeSlug);
    },

    // Dynamic Academic Content Management (Migration 0010)
    async fetchDynamicColleges(): Promise<PublicDynamicCollegeSummary[] | null> {
      if (!client) return null;
      const res = await client.listPublicDynamicColleges();
      return res.data;
    },

    async fetchDynamicCollegeDetail(slug: string): Promise<PublicDynamicCollegeDetail | null> {
      if (!client) return null;
      try {
        const res = await client.getPublicDynamicCollegeDetail(slug);
        return res.data;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) return null;
        throw err;
      }
    },

    async fetchDynamicCourses(collegeSlug?: string): Promise<PublicDynamicCourseSummary[] | null> {
      if (!client) return null;
      const res = await client.listPublicDynamicCourses(collegeSlug);
      return res.data;
    },

    async fetchDynamicCourseDetail(slug: string): Promise<PublicDynamicCourseDetail | null> {
      if (!client) return null;
      try {
        const res = await client.getPublicDynamicCourseDetail(slug);
        return res.data;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) return null;
        throw err;
      }
    },

    async checkBackendHealth(): Promise<{ reachable: boolean; checkedBackend: boolean }> {
      if (!client) {
        return { reachable: true, checkedBackend: false };
      }
      try {
        const res = await client.v1Health();
        return { reachable: res.data.database === "connected", checkedBackend: true };
      } catch {
        return { reachable: false, checkedBackend: true };
      }
    },

    async submitAdmissionEnquiry(
      input: Omit<Partial<AdmissionEnquiryInput>, "consentAccepted"> & {
        consentAccepted?: boolean;
      },
      options?: { simulateDelayMs?: number },
    ): Promise<EnquirySubmissionResult> {
      const parsed = AdmissionEnquirySchema.safeParse(input);
      if (!parsed.success) {
        return {
          ok: false,
          error: "Please correct the highlighted fields and try again.",
          fieldErrors: getFieldErrors(parsed.error),
        };
      }

      if (client) {
        try {
          const response = await client.submitPublicEnquiry({
            ...parsed.data,
            source: "mobile",
          });
          return {
            ok: true,
            mode: "backend",
            persisted: response.data.persisted,
            referenceId: response.data.referenceCode,
            message: `Enquiry received for DDR ${COLLEGE_LABELS[parsed.data.collegeSlug]} College. Reference: ${response.data.referenceCode}.`,
          };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof ApiClientError ? err.message : extractApiErrorMessage(err),
            fieldErrors: err instanceof ApiClientError ? err.fieldErrors : undefined,
            isOffline: !(err instanceof ApiClientError),
          };
        }
      }

      if (!config.isDevelopment) {
        return {
          ok: false,
          error:
            "Online admission enquiry submission is not yet connected in this build. Please contact the institution directly once official contact details are published.",
        };
      }

      const delayMs = options?.simulateDelayMs ?? 350;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      return {
        ok: true,
        mode: "dev_only",
        persisted: false,
        referenceId: generateDevReferenceId(),
        message: `Enquiry validated for DDR ${COLLEGE_LABELS[parsed.data.collegeSlug]} College. Development-only preview: this enquiry has NOT been permanently saved, and no SMS or email was sent.`,
      };
    },
  };
}

export const publicApi = createPublicApi();
