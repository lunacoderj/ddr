import type {
  AcademicCollegeRecord,
  AcademicDependencySummary,
  AcademicEntityStatus,
  AcademicMediaPurpose,
  AcademicMediaUploadResponse,
  AcademicProgramRecord,
  AcademicYearRecord,
  CollegeImageRecord,
  CourseAcademicYearRecord,
  CourseCurriculumSemesterRecord,
  CourseImageRecord,
  CourseTrainingRecord,
  CourseVerificationStatus,
  CreateCollegeImageInput,
  CreateCourseAcademicYearInput,
  CreateCourseCurriculumSemesterInput,
  CreateCourseImageInput,
  CreateCourseTrainingInput,
  CreateDynamicCourseInput,
  CreateDynamicSubjectInput,
  CreateSubjectResourceInput,
  DynamicCollegeRecord,
  DynamicCourseRecord,
  DynamicSubjectRecord,
  PublicDynamicCollegeDetail,
  PublicDynamicCollegeSummary,
  PublicDynamicCourseDetail,
  PublicDynamicCourseSummary,
  ReorderAcademicItemsInput,
  SubjectResourceRecord,
  UpdateCollegeImageInput,
  UpdateCourseAcademicYearInput,
  UpdateCourseCurriculumSemesterInput,
  UpdateCourseImageInput,
  UpdateCourseTrainingInput,
  UpdateDynamicCollegeInput,
  UpdateDynamicCourseInput,
  UpdateDynamicSubjectInput,
  UpdateSubjectResourceInput,
  AccountRecoveryRequestInput,
  AccountStatus,
  AccountStatusHistoryRecord,
  AdminActionHistoryRecord,
  AdminCollegeConfigItem,
  AdminCollegeConfigUpdateInput,
  AdminDashboardSummary,
  AdminDeviceDecisionInput,
  AdminDeviceRecord,
  AdminMobileChangeRecord,
  AdminRevokeReasonInput,
  AdminSessionRecord,
  AdminUserDetail,
  AdminUserStatusUpdateInput,
  AdminUserSummary,
  AdministrationOverview,
  AuditEventDetail,
  AuditEventSummary,
  AuditModule,
  AuditOutcome,
  AuditOverviewStats,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  ApplyCorrectionEditInput,
  AssignCourseTeacherInput,
  AssignStudentEnrollmentInput,
  AttendanceCorrectionDecisionInput,
  AttendanceCorrectionRequestCreateInput,
  AttendanceCorrectionRequestItem,
  AttendanceCorrectionStatus,
  AttendancePolicyDetail,
  AttendancePolicyOverview,
  AttendancePolicyRecord,
  AttendanceRuleHistoryItem,
  AttendanceSessionDetail,
  AttendanceSessionSlot,
  AttendanceSessionStatus,
  AttendanceStatus,
  AttendantCollegeSlot,
  AuthSessionUser,
  AuthTokenResponse,
  CollegeAttendanceRule,
  NotificationListResponse,
  ProvisionAttendantV2Input,
  PublicFacultyFilterQuery,
  SaveAttendanceSessionInput,
  UpdateCollegeAttendanceRulesInput,
  BulkImportCommitProgress,
  BulkImportDashboard,
  BulkImportEntity,
  BulkImportJobStatus,
  BulkImportJobSummary,
  BulkImportRowRecord,
  BulkImportRowStatus,
  BulkImportValidationResult,
  ClassRecord,
  ClassTeacherAssignmentDetail,
  CollegeAccountantSlot,
  CollegeFeeOverview,
  CollegeSlug,
  CommitImportChunkInput,
  ConfigAuditHistoryItem,
  CourseRecord,
  CreateAcademicProgramInput,
  CreateAcademicYearInput,
  CreateAttendanceConfigPolicyInput,
  CreateClassInput,
  CreateCourseInput,
  CreateDepartmentInput,
  CreateFeeConfigPolicyInput,
  CreateFeeConfigStructureInput,
  CreateImportJobInput,
  CreateSectionInput,
  CreateSemesterInput,
  CreateSubjectInput,
  CreateSyllabusDocumentInput,
  DepartmentRecord,
  FacultyAttendanceSummary,
  FacultyClassTeacherAssignInput,
  FacultyDetail,
  FacultyListItem,
  FacultySummary,
  FeeComponentRecord,
  FeeConfigComponentInput,
  FeeConfigComponentUpdateInput,
  FeeConfigurationOverview,
  FeeInstallmentTemplateRecord,
  FeeStructureDetail,
  FeeStructureListItem,
  FeeStructureStatus,
  FinePenaltyPolicyRecord,
  HealthResponse,
  LeadershipProvisionAccountantInput,
  LeadershipProvisionPrincipalInput,
  MobileChangeRequestInput,
  PrincipalAttendanceSummary,
  PrincipalOverview,
  ProcessMobileChangeInput,
  PublicCollege,
  PublicCourse,
  PublicEnquiryCreateInput,
  PublicEnquiryCreateResponse,
  PublicEvent,
  PublicFacultyMember,
  PublicNotice,
  RefreshSessionInput,
  RegisterFacultyInput,
  RegisterPendingWorkstationInput,
  RegisterStudentInput,
  ReplaceFeeInstallmentsInput,
  RequestOtpInput,
  RequestOtpResponse,
  SectionRecord,
  SemesterRecord,
  StudentAttendanceSummary,
  StudentDetail,
  StudentFeesResponse,
  StudentListItem,
  StudentSummary,
  SubjectRecord,
  SyllabusDocumentRecord,
  UpdateAcademicProgramInput,
  UpdateAcademicYearInput,
  UpdateAttendanceConfigPolicyInput,
  UpdateAttendancePolicyStatusInput,
  UpdateClassInput,
  UpdateCollegeInput,
  UpdateCourseInput,
  UpdateDepartmentInput,
  UpdateFacultyAffiliationInput,
  UpdateFacultyProfileInput,
  UpdateFacultyStatusInput,
  UpdateFeeConfigPolicyInput,
  AccountantChangePasswordInput,
  ActivationCompleteInput,
  ActivationStartInput,
  ActivationStartResponse,
  ActivationVerifyEmailInput,
  AdminUpdateFeedbackStatusInput,
  AuthV2ProvisionResult,
  CreateFeedbackReplyInput,
  CreateFeedbackTicketInput,
  FeedbackAttachmentSummary,
  FeedbackCategory,
  FeedbackDashboardStats,
  FeedbackStatus,
  FeedbackTicketDetail,
  FeedbackTicketSummary,
  PasswordLoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
  PaymentFeedbackRequirement,
  PaymentFeedbackSummary,
  ProvisionAccountantV2Input,
  ProvisionFacultyV2Input,
  ProvisionPrincipalV2Input,
  ProvisionStudentV2Input,
  RegisterAccountantDeviceKeyInput,
  ResetAccountantPasswordInput,
  SubmitPaymentFeedbackInput,
  SuperAdminBootstrapStatus,
  UpdateFeeConfigStructureInput,
  UpdateFeeStructureStatusInput,
  UpdateImportMappingInput,
  UpdateLeadershipProfileInput,
  UpdateLeadershipStatusInput,
  UpdateSectionInput,
  UpdateSemesterInput,
  UpdateStudentProfileInput,
  UpdateStudentStatusInput,
  UpdateSubjectInput,
  UpdateSyllabusDocumentInput,
  UploadImportChunkInput,
  UserRole,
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
    publicFaculty: (params?: Partial<PublicFacultyFilterQuery>) =>
      request<ApiSuccessEnvelope<PublicFacultyMember[]>>(
        `/api/v1/public/faculty${toQueryString(params as Record<string, string | number | undefined>)}`,
      ),
    publicFacultyFilterOptions: (collegeSlug?: CollegeSlug) =>
      request<
        ApiSuccessEnvelope<{
          courses: Array<{ id: string; title: string; collegeSlug: CollegeSlug }>;
          academicYears: Array<{ id: string; label: string }>;
          subjects: Array<{ id: string; title: string; code: string; courseId: string }>;
        }>
      >(`/api/v1/public/faculty/filters${toQueryString({ collegeSlug })}`),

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
    /** Phase 5 protected student fees, payments, receipts, and ledger endpoint */
    getStudentOwnFees: () =>
      request<ApiSuccessEnvelope<StudentFeesResponse>>("/api/v1/fees/student/me"),
    /** Phase 5 protected Principal/Super Admin 3-college hierarchical attendance summary */
    getPrincipalAttendanceSummary: (params?: {
      collegeSlug?: CollegeSlug;
      courseId?: string;
      academicYearId?: string;
      sectionId?: string;
      subjectId?: string;
    }) =>
      request<ApiSuccessEnvelope<PrincipalAttendanceSummary>>(
        `/api/v1/attendance/principal/summary${toQueryString(params)}`,
      ),
    /** Phase 5 protected Principal/Super Admin/Accountant college fee overview */
    getCollegeFeeOverview: (collegeSlug: CollegeSlug) =>
      request<ApiSuccessEnvelope<CollegeFeeOverview>>(
        `/api/v1/fees/college/${encodeURIComponent(collegeSlug)}/overview`,
      ),
    attendanceFacultyRecords: (params: { sectionId: string; courseId?: string }) =>
      request<ApiSuccessEnvelope<FacultyAttendanceSummary>>(
        `/api/v1/attendance/faculty/records${toQueryString(params)}`,
      ),

    /** Phase 6 Stage 2 Super Admin dashboard summary */
    getAdminDashboardSummary: () =>
      request<ApiSuccessEnvelope<AdminDashboardSummary>>("/api/v1/admin/dashboard/summary"),

    /** Phase 6 Stage 3 Super Admin Academic Management endpoints */
    adminAcademicColleges: () =>
      request<ApiSuccessEnvelope<AcademicCollegeRecord[]>>("/api/v1/admin/academic/colleges"),
    adminUpdateCollege: (slug: CollegeSlug, input: UpdateCollegeInput) =>
      request<ApiSuccessEnvelope<AcademicCollegeRecord>>(
        `/api/v1/admin/academic/colleges/${encodeURIComponent(slug)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),

    adminListDepartments: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<DepartmentRecord[]>>(`/api/v1/admin/academic/departments${toQueryString(params)}`),
    adminCreateDepartment: (input: CreateDepartmentInput) =>
      request<ApiSuccessEnvelope<DepartmentRecord>>("/api/v1/admin/academic/departments", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateDepartment: (id: string, input: UpdateDepartmentInput) =>
      request<ApiSuccessEnvelope<DepartmentRecord>>(`/api/v1/admin/academic/departments/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteDepartment: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/departments/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListPrograms: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<AcademicProgramRecord[]>>(`/api/v1/admin/academic/programs${toQueryString(params)}`),
    adminCreateProgram: (input: CreateAcademicProgramInput) =>
      request<ApiSuccessEnvelope<AcademicProgramRecord>>("/api/v1/admin/academic/programs", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateProgram: (id: string, input: UpdateAcademicProgramInput) =>
      request<ApiSuccessEnvelope<AcademicProgramRecord>>(`/api/v1/admin/academic/programs/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteProgram: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/programs/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListCourses: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<CourseRecord[]>>(`/api/v1/admin/academic/courses${toQueryString(params)}`),
    adminCreateCourse: (input: CreateCourseInput) =>
      request<ApiSuccessEnvelope<CourseRecord>>("/api/v1/admin/academic/courses", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateCourse: (id: string, input: UpdateCourseInput) =>
      request<ApiSuccessEnvelope<CourseRecord>>(`/api/v1/admin/academic/courses/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteCourse: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/courses/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListAcademicYears: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<AcademicYearRecord[]>>(`/api/v1/admin/academic/academic-years${toQueryString(params)}`),
    adminCreateAcademicYear: (input: CreateAcademicYearInput) =>
      request<ApiSuccessEnvelope<AcademicYearRecord>>("/api/v1/admin/academic/academic-years", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateAcademicYear: (id: string, input: UpdateAcademicYearInput) =>
      request<ApiSuccessEnvelope<AcademicYearRecord>>(`/api/v1/admin/academic/academic-years/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminSetCurrentAcademicYear: (id: string) =>
      request<ApiSuccessEnvelope<AcademicYearRecord>>(`/api/v1/admin/academic/academic-years/${encodeURIComponent(id)}/set-current`, { method: "POST" }),
    adminDeleteAcademicYear: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/academic-years/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListSemesters: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<SemesterRecord[]>>(`/api/v1/admin/academic/semesters${toQueryString(params)}`),
    adminCreateSemester: (input: CreateSemesterInput) =>
      request<ApiSuccessEnvelope<SemesterRecord>>("/api/v1/admin/academic/semesters", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateSemester: (id: string, input: UpdateSemesterInput) =>
      request<ApiSuccessEnvelope<SemesterRecord>>(`/api/v1/admin/academic/semesters/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteSemester: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/semesters/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListSubjects: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<SubjectRecord[]>>(`/api/v1/admin/academic/subjects${toQueryString(params)}`),
    adminCreateSubject: (input: CreateSubjectInput) =>
      request<ApiSuccessEnvelope<SubjectRecord>>("/api/v1/admin/academic/subjects", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateSubject: (id: string, input: UpdateSubjectInput) =>
      request<ApiSuccessEnvelope<SubjectRecord>>(`/api/v1/admin/academic/subjects/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteSubject: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/subjects/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListClasses: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<ClassRecord[]>>(`/api/v1/admin/academic/classes${toQueryString(params)}`),
    adminCreateClass: (input: CreateClassInput) =>
      request<ApiSuccessEnvelope<ClassRecord>>("/api/v1/admin/academic/classes", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateClass: (id: string, input: UpdateClassInput) =>
      request<ApiSuccessEnvelope<ClassRecord>>(`/api/v1/admin/academic/classes/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteClass: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/classes/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListSections: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<SectionRecord[]>>(`/api/v1/admin/academic/sections${toQueryString(params)}`),
    adminCreateSection: (input: CreateSectionInput) =>
      request<ApiSuccessEnvelope<SectionRecord>>("/api/v1/admin/academic/sections", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateSection: (id: string, input: UpdateSectionInput) =>
      request<ApiSuccessEnvelope<SectionRecord>>(`/api/v1/admin/academic/sections/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteSection: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/sections/${encodeURIComponent(id)}`, { method: "DELETE" }),

    adminListSyllabusDocuments: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<SyllabusDocumentRecord[]>>(`/api/v1/admin/academic/syllabus-documents${toQueryString(params)}`),
    adminCreateSyllabusDocument: (input: CreateSyllabusDocumentInput) =>
      request<ApiSuccessEnvelope<SyllabusDocumentRecord>>("/api/v1/admin/academic/syllabus-documents", { method: "POST", body: JSON.stringify(input) }),
    adminUpdateSyllabusDocument: (id: string, input: UpdateSyllabusDocumentInput) =>
      request<ApiSuccessEnvelope<SyllabusDocumentRecord>>(`/api/v1/admin/academic/syllabus-documents/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }),
    adminDeleteSyllabusDocument: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string }>>(`/api/v1/admin/academic/syllabus-documents/${encodeURIComponent(id)}`, { method: "DELETE" }),

    /** Phase 6 Stage 4 Super Admin Student Management endpoints */
    adminStudentSummary: () =>
      request<ApiSuccessEnvelope<StudentSummary>>("/api/v1/admin/students/summary"),
    adminListStudents: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<StudentListItem[]>>(`/api/v1/admin/students${toQueryString(params)}`),
    adminGetStudent: (id: string) =>
      request<ApiSuccessEnvelope<StudentDetail>>(`/api/v1/admin/students/${encodeURIComponent(id)}`),
    adminRegisterStudent: (input: RegisterStudentInput) =>
      request<ApiSuccessEnvelope<StudentDetail>>("/api/v1/admin/students", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateStudentProfile: (id: string, input: UpdateStudentProfileInput) =>
      request<ApiSuccessEnvelope<StudentDetail>>(`/api/v1/admin/students/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    adminAssignStudentEnrollment: (id: string, input: AssignStudentEnrollmentInput) =>
      request<ApiSuccessEnvelope<StudentDetail>>(`/api/v1/admin/students/${encodeURIComponent(id)}/enrollments`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateStudentStatus: (id: string, input: UpdateStudentStatusInput) =>
      request<ApiSuccessEnvelope<StudentDetail>>(`/api/v1/admin/students/${encodeURIComponent(id)}/status`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminCreateStudentMobileChangeRequest: (id: string, input: MobileChangeRequestInput) =>
      request<ApiSuccessEnvelope<{ requestId: string; status: "requested" }>>(
        `/api/v1/admin/students/${encodeURIComponent(id)}/mobile-change-requests`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminCompleteStudentMobileChangeRequest: (id: string, requestId: string) =>
      request<ApiSuccessEnvelope<{ userId: string; revokedSessions: number }>>(
        `/api/v1/admin/students/${encodeURIComponent(id)}/mobile-change-requests/${encodeURIComponent(requestId)}/complete`,
        { method: "POST" },
      ),

    /** Phase 6 Stage 5 Super Admin Faculty Management endpoints */
    adminFacultySummary: () =>
      request<ApiSuccessEnvelope<FacultySummary>>("/api/v1/admin/faculty/summary"),
    adminListFaculty: (params?: Record<string, string | number | undefined>) =>
      request<ApiSuccessEnvelope<FacultyListItem[]>>(`/api/v1/admin/faculty${toQueryString(params)}`),
    adminLookupActiveClassTeacher: (sectionId: string) =>
      request<ApiSuccessEnvelope<ClassTeacherAssignmentDetail | null>>(
        `/api/v1/admin/faculty/class-teacher-lookup${toQueryString({ sectionId })}`,
      ),
    adminGetFaculty: (id: string) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}`),
    adminRegisterFaculty: (input: RegisterFacultyInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>("/api/v1/admin/faculty", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateFacultyProfile: (id: string, input: UpdateFacultyProfileInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    adminUpdateFacultyAffiliation: (id: string, input: UpdateFacultyAffiliationInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}/affiliation`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    adminAssignCourseTeacher: (id: string, input: AssignCourseTeacherInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}/course-assignments`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminDeactivateCourseAssignment: (id: string, assignmentId: string) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(
        `/api/v1/admin/faculty/${encodeURIComponent(id)}/course-assignments/${encodeURIComponent(assignmentId)}/deactivate`,
        { method: "POST" },
      ),
    adminAssignClassTeacher: (id: string, input: FacultyClassTeacherAssignInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}/class-teacher-assignments`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminDeactivateClassTeacherAssignment: (id: string, assignmentId: string) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(
        `/api/v1/admin/faculty/${encodeURIComponent(id)}/class-teacher-assignments/${encodeURIComponent(assignmentId)}/deactivate`,
        { method: "POST" },
      ),
    adminUpdateFacultyStatus: (id: string, input: UpdateFacultyStatusInput) =>
      request<ApiSuccessEnvelope<FacultyDetail>>(`/api/v1/admin/faculty/${encodeURIComponent(id)}/status`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminCreateFacultyMobileChangeRequest: (id: string, input: MobileChangeRequestInput) =>
      request<ApiSuccessEnvelope<{ requestId: string; status: "requested" }>>(
        `/api/v1/admin/faculty/${encodeURIComponent(id)}/mobile-change-requests`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminCompleteFacultyMobileChangeRequest: (id: string, requestId: string) =>
      request<ApiSuccessEnvelope<{ userId: string; revokedSessions: number }>>(
        `/api/v1/admin/faculty/${encodeURIComponent(id)}/mobile-change-requests/${encodeURIComponent(requestId)}/complete`,
        { method: "POST" },
      ),

    /** Phase 6 Stage 6 Super Admin Principal & Accountant Management endpoints */
    adminGetPrincipalOverview: () =>
      request<ApiSuccessEnvelope<PrincipalOverview>>("/api/v1/admin/leadership/principal"),
    adminProvisionPrincipal: (input: LeadershipProvisionPrincipalInput) =>
      request<ApiSuccessEnvelope<PrincipalOverview>>("/api/v1/admin/leadership/principal/provision", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdatePrincipalProfile: (userId: string, input: UpdateLeadershipProfileInput) =>
      request<ApiSuccessEnvelope<PrincipalOverview>>(`/api/v1/admin/leadership/principal/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    adminUpdatePrincipalStatus: (userId: string, input: UpdateLeadershipStatusInput) =>
      request<ApiSuccessEnvelope<PrincipalOverview>>(`/api/v1/admin/leadership/principal/${encodeURIComponent(userId)}/status`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminRevokePrincipalSessions: (userId: string, reason: string) =>
      request<ApiSuccessEnvelope<{ revokedSessions: number }>>(`/api/v1/admin/leadership/principal/${encodeURIComponent(userId)}/sessions/revoke`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    adminCreatePrincipalMobileChange: (userId: string, input: MobileChangeRequestInput) =>
      request<ApiSuccessEnvelope<{ requestId: string; status: "requested" }>>(
        `/api/v1/admin/leadership/principal/${encodeURIComponent(userId)}/mobile-change-requests`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminCompletePrincipalMobileChange: (userId: string, requestId: string) =>
      request<ApiSuccessEnvelope<{ userId: string; revokedSessions: number }>>(
        `/api/v1/admin/leadership/principal/${encodeURIComponent(userId)}/mobile-change-requests/${encodeURIComponent(requestId)}/complete`,
        { method: "POST" },
      ),

    adminGetAccountantsOverview: () =>
      request<ApiSuccessEnvelope<CollegeAccountantSlot[]>>("/api/v1/admin/leadership/accountants"),
    adminProvisionAccountant: (input: LeadershipProvisionAccountantInput) =>
      request<ApiSuccessEnvelope<CollegeAccountantSlot[]>>("/api/v1/admin/leadership/accountants/provision", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateAccountantProfile: (userId: string, input: UpdateLeadershipProfileInput) =>
      request<ApiSuccessEnvelope<CollegeAccountantSlot[]>>(`/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    adminUpdateAccountantStatus: (userId: string, input: UpdateLeadershipStatusInput) =>
      request<ApiSuccessEnvelope<CollegeAccountantSlot[]>>(`/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/status`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminRevokeAccountantSessions: (userId: string, reason: string) =>
      request<ApiSuccessEnvelope<{ revokedSessions: number }>>(`/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/sessions/revoke`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    adminCreateAccountantMobileChange: (userId: string, input: MobileChangeRequestInput) =>
      request<ApiSuccessEnvelope<{ requestId: string; status: "requested" }>>(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/mobile-change-requests`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminCompleteAccountantMobileChange: (userId: string, requestId: string) =>
      request<ApiSuccessEnvelope<{ userId: string; revokedSessions: number }>>(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/mobile-change-requests/${encodeURIComponent(requestId)}/complete`,
        { method: "POST" },
      ),
    adminRegisterPendingWorkstation: (userId: string, input: RegisterPendingWorkstationInput) =>
      request<ApiSuccessEnvelope<{ workstationId: string; status: "pending_approval" }>>(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/workstations`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminApproveWorkstation: (userId: string, workstationId: string) =>
      request<ApiSuccessEnvelope<{ workstationId: string; status: "active"; workstationToken: string }>>(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/workstations/${encodeURIComponent(workstationId)}/approve`,
        { method: "POST" },
      ),
    adminRevokeWorkstation: (userId: string, workstationId: string, reason: string) =>
      request<ApiSuccessEnvelope<{ workstationId: string; revokedSessions: number }>>(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/workstations/${encodeURIComponent(workstationId)}/revoke`,
        { method: "POST", body: JSON.stringify({ reason }) },
      ),
    adminReplaceWorkstationEcdsa: (
      userId: string,
      input: RegisterAccountantDeviceKeyInput & { reason: string },
    ) =>
      request<
        ApiSuccessEnvelope<{
          workstationId: string;
          status: "active";
          revokedWorkstations: number;
          revokedSessions: number;
        }>
      >(
        `/api/v1/admin/leadership/accountants/${encodeURIComponent(userId)}/workstations/replace-ecdsa`,
        { method: "POST", body: JSON.stringify(input) },
      ),

    // Phase 6 Stage 7 — Fee Configuration
    adminGetFeeOverview: () =>
      request<ApiSuccessEnvelope<FeeConfigurationOverview>>("/api/v1/admin/fees/configuration"),
    adminListFeeStructures: (params?: {
      search?: string;
      collegeSlug?: CollegeSlug;
      courseId?: string;
      academicYearId?: string;
      semesterId?: string;
      status?: FeeStructureStatus;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: FeeStructureListItem[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/fees/structures${toQueryString(params)}`,
      ),
    adminGetFeeStructure: (id: string) =>
      request<ApiSuccessEnvelope<FeeStructureDetail>>(
        `/api/v1/admin/fees/structures/${encodeURIComponent(id)}`,
      ),
    adminCreateFeeStructure: (input: CreateFeeConfigStructureInput) =>
      request<ApiSuccessEnvelope<FeeStructureDetail>>("/api/v1/admin/fees/structures", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateFeeStructure: (id: string, input: UpdateFeeConfigStructureInput) =>
      request<ApiSuccessEnvelope<FeeStructureDetail>>(
        `/api/v1/admin/fees/structures/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    adminUpdateFeeStructureStatus: (id: string, input: UpdateFeeStructureStatusInput) =>
      request<ApiSuccessEnvelope<FeeStructureDetail>>(
        `/api/v1/admin/fees/structures/${encodeURIComponent(id)}/status`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminAddFeeComponent: (feeStructureId: string, input: FeeConfigComponentInput) =>
      request<ApiSuccessEnvelope<FeeComponentRecord>>(
        `/api/v1/admin/fees/structures/${encodeURIComponent(feeStructureId)}/components`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminUpdateFeeComponent: (componentId: string, input: FeeConfigComponentUpdateInput) =>
      request<ApiSuccessEnvelope<FeeComponentRecord>>(
        `/api/v1/admin/fees/components/${encodeURIComponent(componentId)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    adminDeleteFeeComponent: (componentId: string) =>
      request<ApiSuccessEnvelope<{ deleted: true; id: string; feeStructureId: string }>>(
        `/api/v1/admin/fees/components/${encodeURIComponent(componentId)}`,
        { method: "DELETE" },
      ),
    adminReplaceFeeInstallments: (input: ReplaceFeeInstallmentsInput) =>
      request<
        ApiSuccessEnvelope<{
          feeStructureId: string;
          totalAmount: string;
          activeInstallmentsTotal: string;
          installments: FeeInstallmentTemplateRecord[];
        }>
      >("/api/v1/admin/fees/installments", {
        method: "PUT",
        body: JSON.stringify(input),
      }),
    adminListFinePolicies: (params?: {
      search?: string;
      collegeSlug?: CollegeSlug;
      academicYearId?: string;
      isActive?: "true" | "false";
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: FinePenaltyPolicyRecord[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/fees/policies${toQueryString(params)}`,
      ),
    adminCreateFinePolicy: (input: CreateFeeConfigPolicyInput) =>
      request<ApiSuccessEnvelope<FinePenaltyPolicyRecord>>("/api/v1/admin/fees/policies", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateFinePolicy: (id: string, input: UpdateFeeConfigPolicyInput) =>
      request<ApiSuccessEnvelope<FinePenaltyPolicyRecord>>(
        `/api/v1/admin/fees/policies/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    adminUpdateFinePolicyStatus: (id: string, isActive: boolean, reason?: string) =>
      request<ApiSuccessEnvelope<FinePenaltyPolicyRecord>>(
        `/api/v1/admin/fees/policies/${encodeURIComponent(id)}/status`,
        { method: "POST", body: JSON.stringify({ isActive, reason }) },
      ),
    adminListFeeConfigHistory: (params?: {
      entityType?: string;
      entityId?: string;
      collegeSlug?: CollegeSlug;
      action?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: ConfigAuditHistoryItem[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/fees/history${toQueryString(params)}`,
      ),

    // Phase 6 Stage 7 — Attendance Policy Configuration
    adminGetAttendancePolicyOverview: () =>
      request<ApiSuccessEnvelope<AttendancePolicyOverview>>("/api/v1/admin/attendance/overview"),
    adminListAttendancePolicies: (params?: {
      collegeSlug?: CollegeSlug;
      courseId?: string;
      academicYearId?: string;
      isActive?: "true" | "false";
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AttendancePolicyRecord[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/attendance/policies${toQueryString(params)}`,
      ),
    adminGetAttendancePolicy: (id: string) =>
      request<ApiSuccessEnvelope<AttendancePolicyDetail>>(
        `/api/v1/admin/attendance/policies/${encodeURIComponent(id)}`,
      ),
    adminCreateAttendancePolicy: (input: CreateAttendanceConfigPolicyInput) =>
      request<ApiSuccessEnvelope<AttendancePolicyDetail>>("/api/v1/admin/attendance/policies", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUpdateAttendancePolicy: (id: string, input: UpdateAttendanceConfigPolicyInput) =>
      request<ApiSuccessEnvelope<AttendancePolicyDetail>>(
        `/api/v1/admin/attendance/policies/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    adminUpdateAttendancePolicyStatus: (id: string, input: UpdateAttendancePolicyStatusInput) =>
      request<ApiSuccessEnvelope<AttendancePolicyDetail>>(
        `/api/v1/admin/attendance/policies/${encodeURIComponent(id)}/status`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminListAttendanceConfigHistory: (params?: {
      entityType?: string;
      entityId?: string;
      collegeSlug?: CollegeSlug;
      action?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: ConfigAuditHistoryItem[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/attendance/history${toQueryString(params)}`,
      ),

    // Phase 6 Stage 8 — Bulk Import & Import History
    adminGetImportDashboard: () =>
      request<ApiSuccessEnvelope<BulkImportDashboard>>("/api/v1/admin/imports/dashboard"),
    adminListImportJobs: (params?: {
      entityType?: BulkImportEntity;
      status?: BulkImportJobStatus;
      collegeSlug?: CollegeSlug;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: BulkImportJobSummary[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/imports/jobs${toQueryString(params)}`,
      ),
    adminGetImportJob: (id: string) =>
      request<ApiSuccessEnvelope<BulkImportJobSummary>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}`,
      ),
    adminListImportRows: (
      id: string,
      params?: { status?: BulkImportRowStatus; page?: number; limit?: number },
    ) =>
      request<ApiSuccessEnvelope<{ items: BulkImportRowRecord[]; total: number; page: number; limit: number }>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/rows${toQueryString(params)}`,
      ),
    adminCreateImportJob: (input: CreateImportJobInput) =>
      request<ApiSuccessEnvelope<BulkImportJobSummary>>("/api/v1/admin/imports/jobs", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminUploadImportChunk: (id: string, input: UploadImportChunkInput) =>
      request<ApiSuccessEnvelope<{ jobId: string; inserted: number; totalRows: number }>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/chunks`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminSaveImportMapping: (id: string, input: UpdateImportMappingInput) =>
      request<ApiSuccessEnvelope<BulkImportJobSummary>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/mapping`,
        { method: "PUT", body: JSON.stringify(input) },
      ),
    adminValidateImportJob: (id: string) =>
      request<ApiSuccessEnvelope<BulkImportValidationResult>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/validate`,
        { method: "POST" },
      ),
    adminCommitImportChunk: (id: string, input?: Partial<CommitImportChunkInput>) =>
      request<ApiSuccessEnvelope<BulkImportCommitProgress>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/commit`,
        { method: "POST", body: JSON.stringify(input ?? {}) },
      ),
    adminRetryImportJob: (id: string) =>
      request<ApiSuccessEnvelope<BulkImportJobSummary>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/retry`,
        { method: "POST" },
      ),
    adminCancelImportJob: (id: string, reason?: string) =>
      request<ApiSuccessEnvelope<BulkImportJobSummary>>(
        `/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/cancel`,
        { method: "POST", body: JSON.stringify({ reason }) },
      ),
    adminDownloadImportErrorsCsv: async (id: string): Promise<string> => {
      const token = await options.getAuthToken?.();
      const headers = new Headers();
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const res = await fetch(`${options.baseUrl.replace(/\/+$/, "")}/api/v1/admin/imports/jobs/${encodeURIComponent(id)}/errors.csv`, {
        headers,
      });
      if (!res.ok) {
        throw new ApiClientError(`Unable to download error report (${res.status}).`, res.status, null);
      }
      return res.text();
    },

    // Phase 6 Stage 9 — Administration & Centralized Audit History
    adminGetAdministrationOverview: () =>
      request<ApiSuccessEnvelope<AdministrationOverview>>("/api/v1/admin/administration/overview"),
    adminListAdminUsers: (params?: {
      search?: string;
      role?: UserRole;
      accountStatus?: AccountStatus;
      collegeSlug?: CollegeSlug;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AdminUserSummary[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/administration/users${toQueryString(params)}`,
      ),
    adminGetAdminUserDetail: (userId: string) =>
      request<ApiSuccessEnvelope<AdminUserDetail>>(
        `/api/v1/admin/administration/users/${encodeURIComponent(userId)}`,
      ),
    adminUpdateAdminUserStatus: (userId: string, input: AdminUserStatusUpdateInput) =>
      request<ApiSuccessEnvelope<{ userId: string; status: AccountStatus; revokedSessions: number }>>(
        `/api/v1/admin/administration/users/${encodeURIComponent(userId)}/status`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminListSessions: (params?: {
      search?: string;
      role?: UserRole;
      status?: "active" | "revoked" | "expired" | "all";
      userId?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AdminSessionRecord[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/administration/sessions${toQueryString(params)}`,
      ),
    adminRevokeSession: (sessionId: string, input: AdminRevokeReasonInput) =>
      request<ApiSuccessEnvelope<{ sessionId: string; userId: string }>>(
        `/api/v1/admin/administration/sessions/${encodeURIComponent(sessionId)}/revoke`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminRevokeAllSessionsForUser: (userId: string, input: AdminRevokeReasonInput) =>
      request<ApiSuccessEnvelope<{ userId: string; revokedSessions: number }>>(
        `/api/v1/admin/administration/users/${encodeURIComponent(userId)}/sessions/revoke`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminListDevices: (params?: {
      search?: string;
      status?: "active" | "pending_approval" | "revoked" | "all";
      role?: UserRole;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AdminDeviceRecord[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/administration/devices${toQueryString(params)}`,
      ),
    adminDecideDevice: (deviceId: string, input: AdminDeviceDecisionInput) =>
      request<ApiSuccessEnvelope<{ deviceId: string; status: "active" | "revoked"; revokedSessions: number }>>(
        `/api/v1/admin/administration/devices/${encodeURIComponent(deviceId)}/status`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminListMobileChanges: (params?: {
      search?: string;
      status?: "requested" | "approved" | "rejected" | "completed" | "all";
      userId?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AdminMobileChangeRecord[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/administration/mobile-change-requests${toQueryString(params)}`,
      ),
    adminProcessMobileChange: (requestId: string, input: ProcessMobileChangeInput) =>
      request<ApiSuccessEnvelope<{ requestId: string; status: "approved" | "rejected" | "completed"; revokedSessions: number }>>(
        `/api/v1/admin/administration/mobile-change-requests/${encodeURIComponent(requestId)}/process`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminListCollegeConfigs: () =>
      request<ApiSuccessEnvelope<AdminCollegeConfigItem[]>>("/api/v1/admin/administration/colleges"),
    adminUpdateCollegeConfig: (collegeSlug: CollegeSlug, input: AdminCollegeConfigUpdateInput) =>
      request<ApiSuccessEnvelope<AdminCollegeConfigItem>>(
        `/api/v1/admin/administration/colleges/${encodeURIComponent(collegeSlug)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),

    adminGetAuditOverview: () =>
      request<ApiSuccessEnvelope<AuditOverviewStats>>("/api/v1/admin/audit/overview"),
    adminListAuditEvents: (params?: {
      search?: string;
      module?: AuditModule;
      action?: string;
      entityType?: string;
      actorUserId?: string;
      actorRole?: UserRole;
      collegeSlug?: CollegeSlug;
      outcome?: AuditOutcome;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AuditEventSummary[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/audit/events${toQueryString(params)}`,
      ),
    adminGetAuditEventDetail: (id: string) =>
      request<ApiSuccessEnvelope<AuditEventDetail>>(
        `/api/v1/admin/audit/events/${encodeURIComponent(id)}`,
      ),
    adminListAdminActionHistory: (params?: {
      search?: string;
      actionType?: string;
      collegeSlug?: CollegeSlug;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AdminActionHistoryRecord[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/audit/admin-actions${toQueryString(params)}`,
      ),
    adminListAccountStatusHistory: (params?: {
      search?: string;
      newStatus?: AccountStatus;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: AccountStatusHistoryRecord[]; total: number; page: number; limit: number; hasMore: boolean }>>(
        `/api/v1/admin/audit/status-history${toQueryString(params)}`,
      ),

    // Phase 6 Stages 11–12 — Updated Firebase Auth V2 & Credential Provisioning
    authV2BootstrapStatus: () =>
      request<ApiSuccessEnvelope<SuperAdminBootstrapStatus>>("/api/v1/auth/v2/bootstrap/status"),
    authV2Login: (input: PasswordLoginInput) =>
      request<ApiSuccessEnvelope<AuthTokenResponse>>("/api/v1/auth/v2/login", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authV2WorkstationChallenge: (identifier: string) =>
      request<ApiSuccessEnvelope<{ challenge: string; expiresAtIso: string }>>(
        "/api/v1/auth/v2/accountant/workstation/challenge",
        { method: "POST", body: JSON.stringify({ identifier }) },
      ),
    authV2RegisterWorkstationKey: (input: RegisterAccountantDeviceKeyInput) =>
      request<ApiSuccessEnvelope<{ workstationId: string; status: string; attestationKind: string }>>(
        "/api/v1/auth/v2/accountant/workstation/register",
        { method: "POST", body: JSON.stringify(input) },
      ),
    authV2AccountantChangePassword: (input: AccountantChangePasswordInput) =>
      request<ApiSuccessEnvelope<{ changed: true; revokedSessions: number }>>(
        "/api/v1/auth/v2/accountant/change-password",
        { method: "POST", body: JSON.stringify(input) },
      ),
    authV2ActivateStart: (input: ActivationStartInput) =>
      request<ApiSuccessEnvelope<ActivationStartResponse>>("/api/v1/auth/v2/activate/start", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authV2ActivateVerifyEmail: (input: ActivationVerifyEmailInput) =>
      request<ApiSuccessEnvelope<{ emailVerified: true }>>(
        "/api/v1/auth/v2/activate/verify-email",
        { method: "POST", body: JSON.stringify(input) },
      ),
    authV2ActivateComplete: (input: ActivationCompleteInput) =>
      request<ApiSuccessEnvelope<{ activated: true; message: string }>>(
        "/api/v1/auth/v2/activate/complete",
        { method: "POST", body: JSON.stringify(input) },
      ),
    authV2PasswordResetRequest: (input: PasswordResetRequestInput) =>
      request<
        ApiSuccessEnvelope<{
          message: string;
          emailChallengeId: string;
          expiresAtIso: string;
          devPreviewCode?: string;
        }>
      >("/api/v1/auth/v2/password-reset/request", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    authV2PasswordResetConfirm: (input: PasswordResetConfirmInput) =>
      request<ApiSuccessEnvelope<{ reset: true; revokedSessions: number }>>(
        "/api/v1/auth/v2/password-reset/confirm",
        { method: "POST", body: JSON.stringify(input) },
      ),

    adminProvisionStudentV2: (input: ProvisionStudentV2Input) =>
      request<ApiSuccessEnvelope<AuthV2ProvisionResult>>("/api/v1/admin/credentials/provision/student", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminProvisionFacultyV2: (input: ProvisionFacultyV2Input) =>
      request<ApiSuccessEnvelope<AuthV2ProvisionResult>>("/api/v1/admin/credentials/provision/faculty", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminProvisionPrincipalV2: (input: ProvisionPrincipalV2Input) =>
      request<ApiSuccessEnvelope<AuthV2ProvisionResult>>("/api/v1/admin/credentials/provision/principal", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminProvisionAccountantV2: (input: ProvisionAccountantV2Input) =>
      request<ApiSuccessEnvelope<AuthV2ProvisionResult>>("/api/v1/admin/credentials/provision/accountant", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    adminReissueStudentActivation: (studentId: string, expiryHours?: number) =>
      request<
        ApiSuccessEnvelope<{
          userId: string;
          oneTimeActivationCredential: string;
          activationExpiresAtIso: string;
          message: string;
        }>
      >(`/api/v1/admin/credentials/students/${encodeURIComponent(studentId)}/activation-credential`, {
        method: "POST",
        body: JSON.stringify(expiryHours ? { expiryHours } : {}),
      }),
    adminReissueFacultyActivation: (facultyId: string, expiryHours?: number) =>
      request<
        ApiSuccessEnvelope<{
          userId: string;
          oneTimeActivationCredential: string;
          activationExpiresAtIso: string;
          message: string;
        }>
      >(`/api/v1/admin/credentials/faculty/${encodeURIComponent(facultyId)}/activation-credential`, {
        method: "POST",
        body: JSON.stringify(expiryHours ? { expiryHours } : {}),
      }),
    adminResetAccountantPassword: (userId: string, input: ResetAccountantPasswordInput) =>
      request<
        ApiSuccessEnvelope<{
          userId: string;
          revokedSessions: number;
          mustChangePassword: boolean;
          message: string;
        }>
      >(`/api/v1/admin/credentials/accountants/${encodeURIComponent(userId)}/reset-password`, {
        method: "POST",
        body: JSON.stringify(input),
      }),

    // Phase 6 Stage 13 — Feedback & Support Tickets
    feedbackCreateTicket: (input: CreateFeedbackTicketInput) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>("/api/v1/feedback/tickets", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    feedbackListMyTickets: (params?: { page?: number; limit?: number }) =>
      request<ApiSuccessEnvelope<{ items: FeedbackTicketSummary[]; total: number; page: number; limit: number }>>(
        `/api/v1/feedback/tickets/me${toQueryString(params)}`,
      ),
    feedbackGetMyTicket: (id: string) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>(
        `/api/v1/feedback/tickets/me/${encodeURIComponent(id)}`,
      ),
    feedbackReplyMyTicket: (id: string, input: CreateFeedbackReplyInput) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>(
        `/api/v1/feedback/tickets/me/${encodeURIComponent(id)}/replies`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    feedbackUploadAttachment: async (ticketId: string, file: File) => {
      const token = await options.getAuthToken?.();
      const headers = new Headers();
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(
        `${options.baseUrl.replace(/\/+$/, "")}/api/v1/feedback/tickets/${encodeURIComponent(ticketId)}/attachments`,
        { method: "POST", headers, body: formData },
      );
      const json = (await res.json()) as ApiSuccessEnvelope<FeedbackAttachmentSummary> | ApiErrorEnvelope;
      if (!res.ok || !("success" in json) || !json.success) {
        const msg = "error" in json ? json.error.message : `Upload failed (${res.status}).`;
        throw new ApiClientError(msg, res.status, json);
      }
      return json;
    },
    feedbackDownloadAttachmentUrl: (attachmentId: string) =>
      `${options.baseUrl.replace(/\/+$/, "")}/api/v1/feedback/attachments/${encodeURIComponent(attachmentId)}`,
    adminFeedbackOverview: () =>
      request<ApiSuccessEnvelope<FeedbackDashboardStats>>("/api/v1/feedback/admin/overview"),
    adminFeedbackListTickets: (params?: {
      search?: string;
      collegeSlug?: CollegeSlug;
      role?: "student" | "attendant" | "faculty";
      category?: FeedbackCategory;
      status?: FeedbackStatus;
      page?: number;
      limit?: number;
    }) =>
      request<ApiSuccessEnvelope<{ items: FeedbackTicketSummary[]; total: number; page: number; limit: number }>>(
        `/api/v1/feedback/admin/tickets${toQueryString(params)}`,
      ),
    adminFeedbackGetTicket: (id: string) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>(
        `/api/v1/feedback/admin/tickets/${encodeURIComponent(id)}`,
      ),
    adminFeedbackReplyTicket: (id: string, input: CreateFeedbackReplyInput) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>(
        `/api/v1/feedback/admin/tickets/${encodeURIComponent(id)}/reply`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminFeedbackUpdateStatus: (id: string, input: AdminUpdateFeedbackStatusInput) =>
      request<ApiSuccessEnvelope<FeedbackTicketDetail>>(
        `/api/v1/feedback/admin/tickets/${encodeURIComponent(id)}/status`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),

    // Attendant Provisioning (Super Admin ONLY — 1 active Attendant per college)
    adminListAttendants: () =>
      request<ApiSuccessEnvelope<AttendantCollegeSlot[]>>("/api/v1/admin/credentials/attendants"),
    adminProvisionAttendantV2: (input: ProvisionAttendantV2Input) =>
      request<ApiSuccessEnvelope<AuthV2ProvisionResult>>("/api/v1/admin/credentials/provision/attendant", {
        method: "POST",
        body: JSON.stringify(input),
      }),

    // Attendance Workflow — Principal / Super Admin
    getAttendanceRules: () =>
      request<ApiSuccessEnvelope<CollegeAttendanceRule[]>>("/api/v1/attendance/workflow/rules"),
    updateAttendanceRules: (input: UpdateCollegeAttendanceRulesInput) =>
      request<
        ApiSuccessEnvelope<{
          batchId: string;
          rules: CollegeAttendanceRule[];
          notifiedAttendants: number;
        }>
      >("/api/v1/attendance/workflow/rules", {
        method: "PUT",
        body: JSON.stringify(input),
      }),
    getAttendanceRuleHistory: (params?: { collegeSlug?: CollegeSlug; limit?: number }) =>
      request<ApiSuccessEnvelope<AttendanceRuleHistoryItem[]>>(
        `/api/v1/attendance/workflow/rules/history${toQueryString(params)}`,
      ),
    getPrincipalAttendanceOverview: (params?: {
      collegeSlug?: CollegeSlug;
      date?: string;
      status?: AttendanceSessionStatus;
    }) =>
      request<
        ApiSuccessEnvelope<{
          rules: CollegeAttendanceRule[];
          sessions: AttendanceSessionDetail[];
          attendanceNotGivenCount: number;
          pendingCorrectionsCount: number;
          lockedSessionsCount: number;
          submittedSessionsCount: number;
        }>
      >(`/api/v1/attendance/workflow/overview${toQueryString(params)}`),
    listAttendanceCorrectionRequests: (params?: {
      collegeSlug?: CollegeSlug;
      status?: AttendanceCorrectionStatus;
    }) =>
      request<ApiSuccessEnvelope<AttendanceCorrectionRequestItem[]>>(
        `/api/v1/attendance/workflow/correction-requests${toQueryString(params)}`,
      ),
    decideAttendanceCorrectionRequest: (
      requestId: string,
      input: AttendanceCorrectionDecisionInput,
    ) =>
      request<ApiSuccessEnvelope<AttendanceCorrectionRequestItem>>(
        `/api/v1/attendance/workflow/correction-requests/${encodeURIComponent(requestId)}/decide`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    triggerAttendanceDeadlineCron: () =>
      request<
        ApiSuccessEnvelope<{
          processedAtIso: string;
          autoLockedSubmitted: number;
          markedDraftAsNotGiven: number;
          createdMissingAsNotGiven: number;
          collegesScanned: number;
        }>
      >("/api/v1/attendance/workflow/cron/process-deadlines", { method: "POST" }),

    // Attendance Workflow — Attendant (strictly college-isolated)
    getAttendantDashboard: (date?: string) =>
      request<
        ApiSuccessEnvelope<{
          college: { id: string; slug: CollegeSlug; name: string };
          rule: CollegeAttendanceRule;
          date: string;
          sections: Array<{
            sectionId: string;
            sectionLabel: string;
            classId: string;
            className: string;
            courseId: string;
            courseTitle: string;
            studentCount: number;
            morningSession: AttendanceSessionDetail | null;
            afternoonSession: AttendanceSessionDetail | null;
          }>;
          myCorrectionRequests: AttendanceCorrectionRequestItem[];
          unreadNotifications: number;
        }>
      >(`/api/v1/attendance/workflow/attendant/dashboard${toQueryString({ date })}`),
    getAttendantSectionRoster: (
      sectionId: string,
      params?: { date?: string; slot?: AttendanceSessionSlot },
    ) =>
      request<
        ApiSuccessEnvelope<{
          section: {
            sectionId: string;
            sectionLabel: string;
            classId: string;
            className: string;
            courseId: string;
            courseTitle: string;
            collegeSlug: CollegeSlug;
          };
          existingSession: AttendanceSessionDetail | null;
          students: Array<{
            studentId: string;
            admissionNumber: string;
            rollNumber: string | null;
            fullName: string;
            status: AttendanceStatus | null;
            remarks: string | null;
          }>;
        }>
      >(
        `/api/v1/attendance/workflow/attendant/sections/${encodeURIComponent(sectionId)}/roster${toQueryString(params)}`,
      ),
    saveAttendanceSession: (input: SaveAttendanceSessionInput) =>
      request<ApiSuccessEnvelope<{ session: AttendanceSessionDetail; notificationsCreated: number }>>(
        "/api/v1/attendance/workflow/attendant/sessions",
        { method: "POST", body: JSON.stringify(input) },
      ),
    createAttendanceCorrectionRequest: (input: AttendanceCorrectionRequestCreateInput) =>
      request<ApiSuccessEnvelope<AttendanceCorrectionRequestItem>>(
        "/api/v1/attendance/workflow/attendant/correction-requests",
        { method: "POST", body: JSON.stringify(input) },
      ),
    applyAttendanceCorrection: (requestId: string, input: ApplyCorrectionEditInput) =>
      request<
        ApiSuccessEnvelope<{
          session: AttendanceSessionDetail;
          correctionsRecorded: number;
          notificationsCreated: number;
        }>
      >(
        `/api/v1/attendance/workflow/attendant/correction-requests/${encodeURIComponent(requestId)}/apply`,
        { method: "POST", body: JSON.stringify(input) },
      ),

    // Attendance Workflow — Student daily morning/afternoon view
    getStudentDailyAttendance: (params?: { fromDate?: string; toDate?: string }) =>
      request<
        ApiSuccessEnvelope<
          Array<{
            sessionId: string;
            sessionDate: string;
            sessionSlot: AttendanceSessionSlot | null;
            periodLabel: string;
            sessionStatus: AttendanceSessionStatus;
            courseTitle: string;
            studentStatus: AttendanceStatus | null;
            remarks: string | null;
            notice: string | null;
          }>
        >
      >(`/api/v1/attendance/workflow/student/daily${toQueryString(params)}`),

    // In-app Notifications (owner-scoped)
    listMyNotifications: (params?: { page?: number; limit?: number }) =>
      request<ApiSuccessEnvelope<NotificationListResponse>>(
        `/api/v1/notifications/me${toQueryString(params)}`,
      ),
    markNotificationRead: (notificationId: string) =>
      request<ApiSuccessEnvelope<{ id: string; isRead: boolean }>>(
        `/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
        { method: "POST" },
      ),
    markAllNotificationsRead: () =>
      request<ApiSuccessEnvelope<{ markedRead: number }>>(
        "/api/v1/notifications/read-all",
        { method: "POST" },
      ),

    // Phase 6 Stage 14 — Mandatory First Fee Payment Feedback
    paymentFeedbackRequirement: () =>
      request<ApiSuccessEnvelope<PaymentFeedbackRequirement>>("/api/v1/payment-feedback/requirement"),
    paymentFeedbackSubmit: (input: SubmitPaymentFeedbackInput) =>
      request<ApiSuccessEnvelope<{ id: string; submittedAtIso: string; message: string }>>(
        "/api/v1/payment-feedback/submit",
        { method: "POST", body: JSON.stringify(input) },
      ),
    adminPaymentFeedbackSummary: () =>
      request<ApiSuccessEnvelope<PaymentFeedbackSummary>>("/api/v1/payment-feedback/admin/summary"),

    // Dynamic Academic Content Management (Migration 0010) — Admin (super_admin)
    uploadAcademicMedia: async (file: File, purpose: AcademicMediaPurpose) => {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", purpose);
      const token = options.getAuthToken ? await options.getAuthToken() : null;
      const headers = new Headers();
      headers.set("Accept", "application/json");
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const res = await fetch(`${normalizedBase}/api/v1/admin/academic-content/media/upload`, {
        method: "POST",
        headers,
        body: form,
      });
      const json = (await res.json()) as
        | ApiSuccessEnvelope<AcademicMediaUploadResponse>
        | ApiErrorEnvelope;
      if (!res.ok || !json.ok) {
        const err = !json.ok ? json.error : undefined;
        throw new ApiClientError(
          err?.message ?? `Upload failed (${res.status}).`,
          res.status,
          json,
          {
            code: err?.code ?? "INTERNAL_ERROR",
            requestId: json.requestId,
            fieldErrors: err?.fieldErrors,
          },
        );
      }
      return json;
    },

    listDynamicColleges: (includeArchived = false) =>
      request<ApiSuccessEnvelope<DynamicCollegeRecord[]>>(
        `/api/v1/admin/academic-content/colleges${toQueryString({ includeArchived: includeArchived ? "true" : undefined })}`,
      ),
    updateDynamicCollege: (id: string, input: UpdateDynamicCollegeInput) =>
      request<ApiSuccessEnvelope<DynamicCollegeRecord>>(
        `/api/v1/admin/academic-content/colleges/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    getDynamicCollegeDependencies: (id: string) =>
      request<ApiSuccessEnvelope<AcademicDependencySummary>>(
        `/api/v1/admin/academic-content/colleges/${encodeURIComponent(id)}/dependencies`,
      ),
    archiveDynamicCollege: (id: string) =>
      request<ApiSuccessEnvelope<DynamicCollegeRecord>>(
        `/api/v1/admin/academic-content/colleges/${encodeURIComponent(id)}/archive`,
        { method: "POST" },
      ),
    restoreDynamicCollege: (id: string) =>
      request<ApiSuccessEnvelope<DynamicCollegeRecord>>(
        `/api/v1/admin/academic-content/colleges/${encodeURIComponent(id)}/restore`,
        { method: "POST" },
      ),

    listCollegeImages: (collegeId?: string) =>
      request<ApiSuccessEnvelope<CollegeImageRecord[]>>(
        `/api/v1/admin/academic-content/college-images${toQueryString({ collegeId })}`,
      ),
    createCollegeImage: (input: CreateCollegeImageInput) =>
      request<ApiSuccessEnvelope<CollegeImageRecord>>(
        "/api/v1/admin/academic-content/college-images",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateCollegeImage: (id: string, input: UpdateCollegeImageInput) =>
      request<ApiSuccessEnvelope<CollegeImageRecord>>(
        `/api/v1/admin/academic-content/college-images/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    deleteCollegeImage: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/college-images/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),
    reorderCollegeImages: (input: ReorderAcademicItemsInput) =>
      request<ApiSuccessEnvelope<{ reordered: number }>>(
        "/api/v1/admin/academic-content/college-images/reorder",
        { method: "POST", body: JSON.stringify(input) },
      ),

    listDynamicCourses: (params?: {
      collegeId?: string;
      status?: AcademicEntityStatus;
      verificationStatus?: CourseVerificationStatus;
      search?: string;
      includeArchived?: boolean;
    }) =>
      request<ApiSuccessEnvelope<DynamicCourseRecord[]>>(
        `/api/v1/admin/academic-content/courses${toQueryString({
          collegeId: params?.collegeId,
          status: params?.status,
          verificationStatus: params?.verificationStatus,
          search: params?.search,
          includeArchived: params?.includeArchived ? "true" : undefined,
        })}`,
      ),
    createDynamicCourse: (input: CreateDynamicCourseInput) =>
      request<ApiSuccessEnvelope<DynamicCourseRecord>>(
        "/api/v1/admin/academic-content/courses",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateDynamicCourse: (id: string, input: UpdateDynamicCourseInput) =>
      request<ApiSuccessEnvelope<DynamicCourseRecord>>(
        `/api/v1/admin/academic-content/courses/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    getDynamicCourseDependencies: (id: string) =>
      request<ApiSuccessEnvelope<AcademicDependencySummary>>(
        `/api/v1/admin/academic-content/courses/${encodeURIComponent(id)}/dependencies`,
      ),
    archiveDynamicCourse: (id: string) =>
      request<ApiSuccessEnvelope<DynamicCourseRecord>>(
        `/api/v1/admin/academic-content/courses/${encodeURIComponent(id)}/archive`,
        { method: "POST" },
      ),
    restoreDynamicCourse: (id: string) =>
      request<ApiSuccessEnvelope<DynamicCourseRecord>>(
        `/api/v1/admin/academic-content/courses/${encodeURIComponent(id)}/restore`,
        { method: "POST" },
      ),
    deleteDynamicCourse: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/courses/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),
    reorderDynamicCourses: (input: ReorderAcademicItemsInput) =>
      request<ApiSuccessEnvelope<{ reordered: number }>>(
        "/api/v1/admin/academic-content/courses/reorder",
        { method: "POST", body: JSON.stringify(input) },
      ),

    listCourseImages: (courseId?: string) =>
      request<ApiSuccessEnvelope<CourseImageRecord[]>>(
        `/api/v1/admin/academic-content/course-images${toQueryString({ courseId })}`,
      ),
    createCourseImage: (input: CreateCourseImageInput) =>
      request<ApiSuccessEnvelope<CourseImageRecord>>(
        "/api/v1/admin/academic-content/course-images",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateCourseImage: (id: string, input: UpdateCourseImageInput) =>
      request<ApiSuccessEnvelope<CourseImageRecord>>(
        `/api/v1/admin/academic-content/course-images/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    deleteCourseImage: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/course-images/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),
    reorderCourseImages: (input: ReorderAcademicItemsInput) =>
      request<ApiSuccessEnvelope<{ reordered: number }>>(
        "/api/v1/admin/academic-content/course-images/reorder",
        { method: "POST", body: JSON.stringify(input) },
      ),

    listCurriculumYears: (courseId?: string) =>
      request<ApiSuccessEnvelope<CourseAcademicYearRecord[]>>(
        `/api/v1/admin/academic-content/curriculum-years${toQueryString({ courseId })}`,
      ),
    createCurriculumYear: (input: CreateCourseAcademicYearInput) =>
      request<ApiSuccessEnvelope<CourseAcademicYearRecord>>(
        "/api/v1/admin/academic-content/curriculum-years",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateCurriculumYear: (id: string, input: UpdateCourseAcademicYearInput) =>
      request<ApiSuccessEnvelope<CourseAcademicYearRecord>>(
        `/api/v1/admin/academic-content/curriculum-years/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    getCurriculumYearDependencies: (id: string) =>
      request<ApiSuccessEnvelope<AcademicDependencySummary>>(
        `/api/v1/admin/academic-content/curriculum-years/${encodeURIComponent(id)}/dependencies`,
      ),
    deleteCurriculumYear: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/curriculum-years/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),
    reorderCurriculumYears: (input: ReorderAcademicItemsInput) =>
      request<ApiSuccessEnvelope<{ reordered: number }>>(
        "/api/v1/admin/academic-content/curriculum-years/reorder",
        { method: "POST", body: JSON.stringify(input) },
      ),

    listCurriculumSemesters: (courseId?: string, academicYearId?: string) =>
      request<ApiSuccessEnvelope<CourseCurriculumSemesterRecord[]>>(
        `/api/v1/admin/academic-content/curriculum-semesters${toQueryString({ courseId, academicYearId })}`,
      ),
    createCurriculumSemester: (input: CreateCourseCurriculumSemesterInput) =>
      request<ApiSuccessEnvelope<CourseCurriculumSemesterRecord>>(
        "/api/v1/admin/academic-content/curriculum-semesters",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateCurriculumSemester: (id: string, input: UpdateCourseCurriculumSemesterInput) =>
      request<ApiSuccessEnvelope<CourseCurriculumSemesterRecord>>(
        `/api/v1/admin/academic-content/curriculum-semesters/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    getCurriculumSemesterDependencies: (id: string) =>
      request<ApiSuccessEnvelope<AcademicDependencySummary>>(
        `/api/v1/admin/academic-content/curriculum-semesters/${encodeURIComponent(id)}/dependencies`,
      ),
    deleteCurriculumSemester: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/curriculum-semesters/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),

    listDynamicSubjects: (params?: {
      courseId?: string;
      courseAcademicYearId?: string;
      curriculumSemesterId?: string;
      status?: AcademicEntityStatus;
    }) =>
      request<ApiSuccessEnvelope<DynamicSubjectRecord[]>>(
        `/api/v1/admin/academic-content/subjects${toQueryString(params)}`,
      ),
    createDynamicSubject: (input: CreateDynamicSubjectInput) =>
      request<ApiSuccessEnvelope<DynamicSubjectRecord>>(
        "/api/v1/admin/academic-content/subjects",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateDynamicSubject: (id: string, input: UpdateDynamicSubjectInput) =>
      request<ApiSuccessEnvelope<DynamicSubjectRecord>>(
        `/api/v1/admin/academic-content/subjects/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    getDynamicSubjectDependencies: (id: string) =>
      request<ApiSuccessEnvelope<AcademicDependencySummary>>(
        `/api/v1/admin/academic-content/subjects/${encodeURIComponent(id)}/dependencies`,
      ),
    deleteDynamicSubject: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/subjects/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),

    listCourseTraining: (courseId?: string) =>
      request<ApiSuccessEnvelope<CourseTrainingRecord[]>>(
        `/api/v1/admin/academic-content/training${toQueryString({ courseId })}`,
      ),
    createCourseTraining: (input: CreateCourseTrainingInput) =>
      request<ApiSuccessEnvelope<CourseTrainingRecord>>(
        "/api/v1/admin/academic-content/training",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateCourseTraining: (id: string, input: UpdateCourseTrainingInput) =>
      request<ApiSuccessEnvelope<CourseTrainingRecord>>(
        `/api/v1/admin/academic-content/training/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    deleteCourseTraining: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/training/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),

    listSubjectResources: (params?: { subjectId?: string; courseId?: string }) =>
      request<ApiSuccessEnvelope<SubjectResourceRecord[]>>(
        `/api/v1/admin/academic-content/subject-resources${toQueryString(params)}`,
      ),
    createSubjectResource: (input: CreateSubjectResourceInput) =>
      request<ApiSuccessEnvelope<SubjectResourceRecord>>(
        "/api/v1/admin/academic-content/subject-resources",
        { method: "POST", body: JSON.stringify(input) },
      ),
    updateSubjectResource: (id: string, input: UpdateSubjectResourceInput) =>
      request<ApiSuccessEnvelope<SubjectResourceRecord>>(
        `/api/v1/admin/academic-content/subject-resources/${encodeURIComponent(id)}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    deleteSubjectResource: (id: string) =>
      request<ApiSuccessEnvelope<{ deleted: true }>>(
        `/api/v1/admin/academic-content/subject-resources/${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ),

    // Public Dynamic Academic Content (published-only)
    listPublicDynamicColleges: () =>
      request<ApiSuccessEnvelope<PublicDynamicCollegeSummary[]>>(
        "/api/v1/public/academic/colleges",
      ),
    getPublicDynamicCollegeDetail: (slug: string) =>
      request<ApiSuccessEnvelope<PublicDynamicCollegeDetail>>(
        `/api/v1/public/academic/colleges/${encodeURIComponent(slug)}`,
      ),
    listPublicDynamicCourses: (collegeSlug?: string) =>
      request<ApiSuccessEnvelope<PublicDynamicCourseSummary[]>>(
        `/api/v1/public/academic/courses${toQueryString({ collegeSlug })}`,
      ),
    getPublicDynamicCourseDetail: (slug: string) =>
      request<ApiSuccessEnvelope<PublicDynamicCourseDetail>>(
        `/api/v1/public/academic/courses/${encodeURIComponent(slug)}`,
      ),

    request,
  };
}
