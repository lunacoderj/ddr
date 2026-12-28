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
 * Clean public API integration layer for `@ddr/mobile`.
 *
 * Phase 3 operates without a live backend connection by default:
 * - Reads return strictly verified baseline data and honest empty lists.
 * - Enquiry submissions validate via shared Zod schema and explicitly report
 *   `persisted: false` (development-only; never claims permanent storage).
 * - In Phase 4+, setting `EXPO_PUBLIC_API_BASE_URL` routes calls through
 *   `@ddr/api-client` with zero screen rewrites.
 */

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
  return createApiClient({ baseUrl: config.apiBaseUrl });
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

    async fetchColleges(): Promise<PublicCollege[]> {
      return getPublicColleges();
    },

    async fetchCollegeBySlug(slug: string): Promise<PublicCollege | null> {
      return getPublicCollegeBySlug(slug);
    },

    async fetchCourses(collegeSlug?: CollegeSlug): Promise<PublicCourse[]> {
      return getPublicCourses(collegeSlug);
    },

    async fetchCourseBySlug(slug: string): Promise<PublicCourse | null> {
      return getPublicCourseBySlug(slug);
    },

    async fetchFaculty(collegeSlug?: CollegeSlug): Promise<PublicFacultyMember[]> {
      return getPublicFaculty(collegeSlug);
    },

    async fetchFacilities(collegeSlug?: CollegeSlug): Promise<PublicFacility[]> {
      return getPublicFacilities(collegeSlug);
    },

    async fetchNotices(collegeSlug?: CollegeSlug): Promise<PublicNotice[]> {
      return getPublicNotices(collegeSlug);
    },

    async fetchEvents(collegeSlug?: CollegeSlug): Promise<PublicEvent[]> {
      return getPublicEvents(collegeSlug);
    },

    async fetchGallery(collegeSlug?: CollegeSlug): Promise<PublicGalleryItem[]> {
      return getPublicGallery(collegeSlug);
    },

    // Dynamic Academic Content Management (Migration 0010)
    async fetchDynamicColleges(): Promise<PublicDynamicCollegeSummary[] | null> {
      if (!client) return null;
      try {
        const res = await client.listPublicDynamicColleges();
        return res.data;
      } catch {
        return null;
      }
    },

    async fetchDynamicCollegeDetail(slug: string): Promise<PublicDynamicCollegeDetail | null> {
      if (!client) return null;
      try {
        const res = await client.getPublicDynamicCollegeDetail(slug);
        return res.data;
      } catch {
        return null;
      }
    },

    async fetchDynamicCourses(collegeSlug?: string): Promise<PublicDynamicCourseSummary[] | null> {
      if (!client) return null;
      try {
        const res = await client.listPublicDynamicCourses(collegeSlug);
        return res.data;
      } catch {
        return null;
      }
    },

    async fetchDynamicCourseDetail(slug: string): Promise<PublicDynamicCourseDetail | null> {
      if (!client) return null;
      try {
        const res = await client.getPublicDynamicCourseDetail(slug);
        return res.data;
      } catch {
        return null;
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
