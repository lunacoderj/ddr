import type {
  AccountRecoveryRequestInput,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  AuthSessionUser,
  AuthTokenResponse,
  CollegeSlug,
  FacultyAttendanceSummary,
  HealthResponse,
  PublicCollege,
  PublicCourse,
  PublicEnquiryCreateInput,
  PublicEnquiryCreateResponse,
  PublicEvent,
  PublicFacultyMember,
  PublicNotice,
  RefreshSessionInput,
  RequestOtpInput,
  RequestOtpResponse,
  StudentAttendanceSummary,
  V1HealthData,
  VerifyOtpInput,
} from "@ddr/contracts";

export interface ApiClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  getAuthToken?: () => Promise<string | null> | string | null;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly code?: string;
  readonly requestId?: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    body: unknown,
    meta?: { code?: string; requestId?: string; fieldErrors?: Record<string, string> },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.body = body;
    this.code = meta?.code;
    this.requestId = meta?.requestId;
    this.fieldErrors = meta?.fieldErrors;
  }
}

export interface PublicQueryParams {
  collegeSlug?: CollegeSlug;
  search?: string;
  page?: number;
  limit?: number;
}

function toQueryString(params?: Record<string, string | number | undefined>): string {
  if (!params) return "";
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  const built = qs.toString();
  return built ? `?${built}` : "";
}

export function createApiClient(options: ApiClientOptions) {
  const normalizedBase = options.baseUrl.replace(/\/+$/, "");
  const defaultTimeout = options.timeoutMs ?? 8000;

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = options.getAuthToken ? await options.getAuthToken() : null;
    const headers = new Headers(init?.headers);
    headers.set("Accept", "application/json");
    if (init?.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const controller = new AbortController();
    const timer =
      init?.signal || defaultTimeout <= 0
        ? null
        : setTimeout(() => controller.abort(), defaultTimeout);

    try {
      const res = await fetch(`${normalizedBase}${path}`, {
        ...init,
        headers,
        signal: init?.signal ?? controller.signal,
      });

      const contentType = res.headers.get("content-type") ?? "";
      const payload: unknown = contentType.includes("application/json")
        ? await res.json()
        : await res.text();

      if (!res.ok) {
        const envelope =
          typeof payload === "object" && payload !== null
            ? (payload as Partial<ApiErrorEnvelope>)
            : null;
        throw new ApiClientError(
          envelope?.error?.message ?? `API request failed (${res.status})`,
          res.status,
          payload,
          {
            code: envelope?.error?.code,
            requestId: envelope?.requestId ?? res.headers.get("x-request-id") ?? undefined,
            fieldErrors: envelope?.error?.fieldErrors,
          },
        );
      }
      return payload as T;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    /** Legacy Phase 0 liveness check */
    health: () => request<HealthResponse>("/health"),

    /** Phase 4 v1 health check including database status */
    v1Health: () => request<ApiSuccessEnvelope<V1HealthData>>("/api/v1/health"),

    /** Public read-only endpoints (zero private fields returned) */
    publicColleges: (params?: Pick<PublicQueryParams, "page" | "limit">) =>
      request<ApiSuccessEnvelope<PublicCollege[]>>(
        `/api/v1/public/colleges${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),
    publicCollegeBySlug: (slug: string) =>
      request<ApiSuccessEnvelope<PublicCollege>>(
        `/api/v1/public/colleges/${encodeURIComponent(slug)}`,
      ),
    publicCourses: (params?: PublicQueryParams) =>
      request<ApiSuccessEnvelope<PublicCourse[]>>(
        `/api/v1/public/courses${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),
    publicCourseBySlug: (slug: string) =>
      request<ApiSuccessEnvelope<PublicCourse>>(
        `/api/v1/public/courses/${encodeURIComponent(slug)}`,
      ),
    publicNotices: (params?: PublicQueryParams) =>
      request<ApiSuccessEnvelope<PublicNotice[]>>(
        `/api/v1/public/notices${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),
    publicEvents: (params?: PublicQueryParams & { kind?: "all" | "event" | "achievement" }) =>
      request<ApiSuccessEnvelope<PublicEvent[]>>(
        `/api/v1/public/events${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),
    publicFaculty: (params?: PublicQueryParams) =>
      request<ApiSuccessEnvelope<PublicFacultyMember[]>>(
        `/api/v1/public/faculty${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),

    /** Public admission enquiry submission */
    submitPublicEnquiry: (input: PublicEnquiryCreateInput) =>
      request<ApiSuccessEnvelope<PublicEnquiryCreateResponse>>("/api/v1/public/enquiries", {
        method: "POST",
        body: JSON.stringify(input),
      }),

    /** Phase 5 authentication & session endpoints */
    authRequestOtp: (input: RequestOtpInput) =>
      request<ApiSuccessEnvelope<RequestOtpResponse>>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authVerifyOtp: (input: VerifyOtpInput) =>
      request<ApiSuccessEnvelope<AuthTokenResponse>>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authRefresh: (input: RefreshSessionInput) =>
      request<ApiSuccessEnvelope<AuthTokenResponse>>("/api/v1/auth/refresh", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authLogout: () =>
      request<ApiSuccessEnvelope<{ loggedOut: true }>>("/api/v1/auth/logout", {
        method: "POST",
      }),
    authMe: () => request<ApiSuccessEnvelope<AuthSessionUser>>("/api/v1/auth/me"),
    authRecoveryRequest: (input: AccountRecoveryRequestInput) =>
      request<ApiSuccessEnvelope<RequestOtpResponse>>("/api/v1/auth/recovery/request", {
        method: "POST",
        body: JSON.stringify(input),
      }),

    /** Phase 5 protected attendance endpoints */
    attendanceStudentMe: () =>
      request<ApiSuccessEnvelope<StudentAttendanceSummary>>("/api/v1/attendance/student/me"),
    attendanceFacultyRecords: (params: { sectionId: string; courseId?: string }) =>
      request<ApiSuccessEnvelope<FacultyAttendanceSummary>>(
        `/api/v1/attendance/faculty/records${toQueryString(params)}`,
      ),

    request,
  };
}
