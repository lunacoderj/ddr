import { and, eq, inArray, sql } from "drizzle-orm";
import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  TIMEZONE_DEFAULT,
  type ApplyCorrectionEditInput,
  type AttendanceCorrectionDecisionInput,
  type AttendanceCorrectionRequestCreateInput,
  type AttendanceCorrectionRequestItem,
  type AttendanceCorrectionStatus,
  type AttendanceMode,
  type AttendanceRuleHistoryItem,
  type AttendanceSessionDetail,
  type AttendanceSessionSlot,
  type AttendanceSessionStatus,
  type AttendanceStatus,
  type AuthSessionUser,
  type CollegeAttendanceRule,
  type CollegeSlug,
  type SaveAttendanceSessionInput,
  type UpdateCollegeAttendanceRulesInput,
} from "@ddr/contracts";
import type { DdrDatabase } from "../client.ts";
import {
  attendanceCorrectionRequests,
  attendanceCorrections,
  attendanceRuleHistory,
  attendanceSessions,
  auditLogs,
  classes,
  collegeAttendanceRules,
  colleges,
  courses,
  sections,
  studentAttendanceRecords,
  studentProfiles,
} from "../schema/index.ts";
import type { RequestMeta } from "./auth-repository.ts";
import { insertNotificationIdempotent } from "./notification-repository.ts";

export class AttendanceWorkflowError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "FORBIDDEN" | "VALIDATION_ERROR";

  constructor(code: AttendanceWorkflowError["code"], message: string) {
    super(message);
    this.name = "AttendanceWorkflowError";
    this.code = code;
  }
}

// ============================================================================
// Pure Timezone Helpers (Asia/Kolkata default — UTC+05:30, zero locale drift)
// ============================================================================

export function assertValidTimeZone(tz: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    throw new AttendanceWorkflowError("VALIDATION_ERROR", `Invalid IANA timezone: ${tz}`);
  }
}

function getTimeZoneOffsetMinutes(dateUtc: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  }).formatToParts(dateUtc);
  const tzName = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+0";
  if (tzName === "GMT" || tzName === "UTC") return 0;
  const match = /^GMT([+-])(\d{1,2})(?::?(\d{2}))?$/.exec(tzName);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2] ?? 0);
  const mins = Number(match[3] ?? 0);
  return sign * (hours * 60 + mins);
}

/**
 * Converts a local calendar date (`YYYY-MM-DD`) and time (`HH:mm`) in `timeZone`
 * into an exact UTC `Date` timestamp.
 */
export function computeZonedDeadlineUtc(
  dateStr: string,
  timeHHMM: string,
  timeZone: string = TIMEZONE_DEFAULT,
): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeHHMM.split(":").map(Number);
  const approxUtcMs = Date.UTC(y!, m! - 1, d!, hh!, mm!, 0, 0);
  const offsetMin = getTimeZoneOffsetMinutes(new Date(approxUtcMs), timeZone);
  const targetUtcMs = approxUtcMs - offsetMin * 60_000;
  // Recompute offset once at the adjusted instant (handles DST edge cases if another TZ is ever chosen)
  const refinedOffsetMin = getTimeZoneOffsetMinutes(new Date(targetUtcMs), timeZone);
  return new Date(approxUtcMs - refinedOffsetMin * 60_000);
}

export function getLocalDateString(now: Date, timeZone: string = TIMEZONE_DEFAULT): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function effectiveDeadlinesForMode(
  mode: AttendanceMode,
  morningTime: string,
  afternoonTime: string,
): { morning: string; afternoon: string } {
  if (mode === "fixed_deadlines") {
    return { morning: "12:00", afternoon: "16:00" };
  }
  return { morning: morningTime, afternoon: afternoonTime };
}

function ensurePrincipalOrSuperAdmin(actor: AuthSessionUser) {
  if (!actor.roles.includes("principal") && !actor.roles.includes("super_admin")) {
    throw new AttendanceWorkflowError(
      "FORBIDDEN",
      "Only the Principal or Super Admin may manage college attendance rules and correction approvals.",
    );
  }
}

function ensureAttendantWithCollege(actor: AuthSessionUser) {
  if (!actor.roles.includes("attendant") || !actor.attendant) {
    throw new AttendanceWorkflowError(
      "FORBIDDEN",
      "An active college-assigned Attendant account is required for this action.",
    );
  }
  return actor.attendant;
}

export interface DeadlineProcessorResult {
  processedAtIso: string;
  autoLockedSubmitted: number;
  markedDraftAsNotGiven: number;
  createdMissingAsNotGiven: number;
  collegesScanned: number;
}

export interface AttendanceWorkflowRepository {
  // Principal / Super Admin rule management
  getCollegeRules(): Promise<CollegeAttendanceRule[]>;
  getRuleHistory(collegeSlug?: CollegeSlug, limit?: number): Promise<AttendanceRuleHistoryItem[]>;
  updateCollegeRules(
    input: UpdateCollegeAttendanceRulesInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<{ batchId: string; rules: CollegeAttendanceRule[]; notifiedAttendants: number }>;

  // Principal / Super Admin oversight
  getPrincipalOverview(params?: {
    collegeSlug?: CollegeSlug;
    date?: string;
    status?: AttendanceSessionStatus;
  }): Promise<{
    rules: CollegeAttendanceRule[];
    sessions: AttendanceSessionDetail[];
    attendanceNotGivenCount: number;
    pendingCorrectionsCount: number;
    lockedSessionsCount: number;
    submittedSessionsCount: number;
  }>;
  listCorrectionRequests(params?: {
    collegeSlug?: CollegeSlug;
    status?: AttendanceCorrectionStatus;
    requesterUserId?: string;
  }): Promise<AttendanceCorrectionRequestItem[]>;
  decideCorrectionRequest(
    requestId: string,
    input: AttendanceCorrectionDecisionInput,
    actor: AuthSessionUser,
    meta: RequestMeta,
  ): Promise<AttendanceCorrectionRequestItem>;

  // Attendant workflow (strictly college-isolated!)
  getAttendantDashboard(
    actor: AuthSessionUser,
    date?: string,
  ): Promise<{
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
  }>;
  getSectionRoster(
    actor: AuthSessionUser,
    sectionId: string,
    sessionDate?: string,
    sessionSlot?: AttendanceSessionSlot,
  ): Promise<{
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
  }>;
  saveAttendanceSession(
    actor: AuthSessionUser,
    input: SaveAttendanceSessionInput,
    meta: RequestMeta,
  ): Promise<{ session: AttendanceSessionDetail; notificationsCreated: number }>;
  requestCorrection(
    actor: AuthSessionUser,
    input: AttendanceCorrectionRequestCreateInput,
    meta: RequestMeta,
  ): Promise<AttendanceCorrectionRequestItem>;
  applyApprovedCorrection(
    actor: AuthSessionUser,
    requestId: string,
    input: ApplyCorrectionEditInput,
    meta: RequestMeta,
  ): Promise<{
    session: AttendanceSessionDetail;
    correctionsRecorded: number;
    notificationsCreated: number;
  }>;

  // Student daily morning/afternoon attendance view (never exposes peers!)
  getStudentDailySessions(
    actor: AuthSessionUser,
    params?: { fromDate?: string; toDate?: string },
  ): Promise<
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
  >;

  // Automatic deadline processor (Worker Cron Trigger — idempotent!)
  processDueAttendanceDeadlines(now?: Date): Promise<DeadlineProcessorResult>;
}

const DEFAULT_RULE_VALUES = {
  mode: "flexible" as AttendanceMode,
  timezone: TIMEZONE_DEFAULT,
  morningDeadlineTime: "12:00",
  afternoonDeadlineTime: "16:00",
};

export function createDrizzleAttendanceWorkflowRepository(
  rawDb: unknown,
): AttendanceWorkflowRepository {
  const db = rawDb as DdrDatabase;

  type DbOrTx = DdrDatabase | Parameters<Parameters<DdrDatabase["transaction"]>[0]>[0];

  async function loadRuleForCollegeId(
    collegeId: string,
    executor: DbOrTx = db,
  ): Promise<CollegeAttendanceRule> {
    const res = await executor.execute<{
      college_id: string;
      college_slug: CollegeSlug;
      college_name: string;
      mode: AttendanceMode | null;
      timezone: string | null;
      morning_deadline_time: string | null;
      afternoon_deadline_time: string | null;
      effective_from: Date | string | null;
      updated_by_user_id: string | null;
      updated_by_name: string | null;
      notes: string | null;
    }>(sql`
      SELECT
        c.id AS college_id,
        c.slug AS college_slug,
        c.name AS college_name,
        r.mode,
        r.timezone,
        r.morning_deadline_time,
        r.afternoon_deadline_time,
        r.effective_from,
        r.updated_by_user_id,
        up.full_name AS updated_by_name,
        r.notes
      FROM public.colleges c
      LEFT JOIN public.college_attendance_rules r ON r.college_id = c.id
      LEFT JOIN public.user_profiles up ON up.id = r.updated_by_user_id
      WHERE c.id = ${collegeId}::uuid
      LIMIT 1
    `);
    const row = res.rows[0];
    if (!row) throw new AttendanceWorkflowError("NOT_FOUND", "College not found.");
    return {
      collegeId: row.college_id,
      collegeSlug: row.college_slug,
      collegeName: row.college_name,
      mode: row.mode ?? DEFAULT_RULE_VALUES.mode,
      timezone: row.timezone ?? DEFAULT_RULE_VALUES.timezone,
      morningDeadlineTime: row.morning_deadline_time ?? DEFAULT_RULE_VALUES.morningDeadlineTime,
      afternoonDeadlineTime:
        row.afternoon_deadline_time ?? DEFAULT_RULE_VALUES.afternoonDeadlineTime,
      effectiveFromIso: row.effective_from
        ? new Date(row.effective_from).toISOString()
        : new Date(0).toISOString(),
      updatedByUserId: row.updated_by_user_id,
      updatedByName: row.updated_by_name,
      notes: row.notes,
      hasActiveRule: row.mode !== null,
    };
  }

  async function loadSessionDetails(
    whereSql: ReturnType<typeof sql>,
  ): Promise<AttendanceSessionDetail[]> {
    const res = await db.execute<{
      id: string;
      college_id: string;
      college_slug: CollegeSlug;
      course_id: string;
      course_title: string;
      class_id: string;
      class_name: string;
      section_id: string;
      section_label: string;
      session_date: string;
      session_slot: AttendanceSessionSlot | null;
      session_status: AttendanceSessionStatus;
      rule_mode_snapshot: AttendanceMode | null;
      timezone: string;
      deadline_at: Date | string | null;
      submitted_at: Date | string | null;
      confirmed_at: Date | string | null;
      locked_at: Date | string | null;
      relocked_at: Date | string | null;
      auto_locked: boolean;
      attendant_user_id: string | null;
      active_correction_request_id: string | null;
      present_count: number;
      absent_count: number;
      late_count: number;
      excused_count: number;
      total_records: number;
    }>(sql`
      SELECT
        s.id,
        s.college_id,
        col.slug AS college_slug,
        s.course_id,
        cr.title AS course_title,
        s.class_id,
        cl.name AS class_name,
        s.section_id,
        sec.label AS section_label,
        s.session_date::text AS session_date,
        s.session_slot,
        s.session_status,
        s.rule_mode_snapshot,
        s.timezone,
        s.deadline_at,
        s.submitted_at,
        s.confirmed_at,
        s.locked_at,
        s.relocked_at,
        s.auto_locked,
        s.attendant_user_id,
        s.active_correction_request_id,
        COALESCE(SUM(CASE WHEN sar.status = 'present' THEN 1 ELSE 0 END), 0)::int AS present_count,
        COALESCE(SUM(CASE WHEN sar.status = 'absent' THEN 1 ELSE 0 END), 0)::int AS absent_count,
        COALESCE(SUM(CASE WHEN sar.status = 'late' THEN 1 ELSE 0 END), 0)::int AS late_count,
        COALESCE(SUM(CASE WHEN sar.status = 'excused' THEN 1 ELSE 0 END), 0)::int AS excused_count,
        COUNT(sar.id)::int AS total_records
      FROM public.attendance_sessions s
      INNER JOIN public.colleges col ON col.id = s.college_id
      INNER JOIN public.courses cr ON cr.id = s.course_id
      INNER JOIN public.classes cl ON cl.id = s.class_id
      INNER JOIN public.sections sec ON sec.id = s.section_id
      LEFT JOIN public.student_attendance_records sar ON sar.session_id = s.id
      WHERE ${whereSql}
      GROUP BY
        s.id, col.slug, cr.title, cl.name, sec.label
      ORDER BY s.session_date DESC, s.session_slot ASC NULLS LAST, sec.label ASC
    `);

    return res.rows.map((r) => ({
      id: r.id,
      collegeId: r.college_id,
      collegeSlug: r.college_slug,
      courseId: r.course_id,
      courseTitle: r.course_title,
      classId: r.class_id,
      className: r.class_name,
      sectionId: r.section_id,
      sectionLabel: r.section_label,
      sessionDate: r.session_date,
      sessionSlot: r.session_slot,
      sessionStatus: r.session_status,
      ruleModeSnapshot: r.rule_mode_snapshot,
      timezone: r.timezone,
      deadlineAtIso: r.deadline_at ? new Date(r.deadline_at).toISOString() : null,
      submittedAtIso: r.submitted_at ? new Date(r.submitted_at).toISOString() : null,
      confirmedAtIso: r.confirmed_at ? new Date(r.confirmed_at).toISOString() : null,
      lockedAtIso: r.locked_at ? new Date(r.locked_at).toISOString() : null,
      relockedAtIso: r.relocked_at ? new Date(r.relocked_at).toISOString() : null,
      autoLocked: r.auto_locked,
      attendantUserId: r.attendant_user_id,
      activeCorrectionRequestId: r.active_correction_request_id,
      presentCount: Number(r.present_count),
      absentCount: Number(r.absent_count),
      lateCount: Number(r.late_count),
      excusedCount: Number(r.excused_count),
      totalRecords: Number(r.total_records),
    }));
  }

  async function loadCorrectionItems(
    whereSql: ReturnType<typeof sql>,
  ): Promise<AttendanceCorrectionRequestItem[]> {
    const res = await db.execute<{
      id: string;
      college_id: string;
      college_slug: CollegeSlug;
      college_name: string;
      session_id: string;
      section_label: string;
      class_name: string;
      course_title: string;
      session_date: string;
      session_slot: AttendanceSessionSlot;
      requested_by_user_id: string;
      requested_by_name: string;
      reason: string;
      status: AttendanceCorrectionStatus;
      decided_by_user_id: string | null;
      decided_by_name: string | null;
      decided_at: Date | string | null;
      decision_reason: string | null;
      unlocked_at: Date | string | null;
      relocked_at: Date | string | null;
      created_at: Date | string;
    }>(sql`
      SELECT
        acr.id,
        acr.college_id,
        col.slug AS college_slug,
        col.name AS college_name,
        acr.session_id,
        sec.label AS section_label,
        cl.name AS class_name,
        cr.title AS course_title,
        acr.session_date::text AS session_date,
        acr.session_slot,
        acr.requested_by_user_id,
        req_u.full_name AS requested_by_name,
        acr.reason,
        acr.status,
        acr.decided_by_user_id,
        dec_u.full_name AS decided_by_name,
        acr.decided_at,
        acr.decision_reason,
        acr.unlocked_at,
        acr.relocked_at,
        acr.created_at
      FROM public.attendance_correction_requests acr
      INNER JOIN public.colleges col ON col.id = acr.college_id
      INNER JOIN public.attendance_sessions s ON s.id = acr.session_id
      INNER JOIN public.sections sec ON sec.id = s.section_id
      INNER JOIN public.classes cl ON cl.id = s.class_id
      INNER JOIN public.courses cr ON cr.id = s.course_id
      INNER JOIN public.user_profiles req_u ON req_u.id = acr.requested_by_user_id
      LEFT JOIN public.user_profiles dec_u ON dec_u.id = acr.decided_by_user_id
      WHERE ${whereSql}
      ORDER BY acr.created_at DESC
    `);

    return res.rows.map((r) => ({
      id: r.id,
      collegeId: r.college_id,
      collegeSlug: r.college_slug,
      collegeName: r.college_name,
      sessionId: r.session_id,
      sectionLabel: r.section_label,
      className: r.class_name,
      courseTitle: r.course_title,
      sessionDate: r.session_date,
      sessionSlot: r.session_slot,
      requestedByUserId: r.requested_by_user_id,
      requestedByName: r.requested_by_name,
      reason: r.reason,
      status: r.status,
      decidedByUserId: r.decided_by_user_id,
      decidedByName: r.decided_by_name,
      decidedAtIso: r.decided_at ? new Date(r.decided_at).toISOString() : null,
      decisionReason: r.decision_reason,
      unlockedAtIso: r.unlocked_at ? new Date(r.unlocked_at).toISOString() : null,
      relockedAtIso: r.relocked_at ? new Date(r.relocked_at).toISOString() : null,
      createdAtIso: new Date(r.created_at).toISOString(),
    }));
  }

  return {
    async getCollegeRules(): Promise<CollegeAttendanceRule[]> {
      const colRows = await db.select({ id: colleges.id }).from(colleges).orderBy(colleges.slug);
      return Promise.all(colRows.map((c) => loadRuleForCollegeId(c.id)));
    },

    async getRuleHistory(collegeSlug, limit = 50): Promise<AttendanceRuleHistoryItem[]> {
      const safeLimit = Math.min(200, Math.max(1, limit));
      const filter = collegeSlug ? sql`col.slug = ${collegeSlug}::public.college_slug` : sql`1 = 1`;
      const res = await db.execute<{
        id: string;
        batch_id: string;
        college_slug: CollegeSlug;
        college_name: string;
        selected_colleges: string[];
        previous_mode: AttendanceMode | null;
        new_mode: AttendanceMode;
        previous_morning_time: string | null;
        new_morning_time: string;
        previous_afternoon_time: string | null;
        new_afternoon_time: string;
        timezone: string;
        changed_by_user_id: string;
        changed_by_name: string | null;
        reason: string | null;
        effective_from: Date | string;
        created_at: Date | string;
      }>(sql`
        SELECT
          h.id, h.batch_id, col.slug AS college_slug, col.name AS college_name,
          h.selected_colleges, h.previous_mode, h.new_mode,
          h.previous_morning_time, h.new_morning_time,
          h.previous_afternoon_time, h.new_afternoon_time,
          h.timezone, h.changed_by_user_id, up.full_name AS changed_by_name,
          h.reason, h.effective_from, h.created_at
        FROM public.attendance_rule_history h
        INNER JOIN public.colleges col ON col.id = h.college_id
        LEFT JOIN public.user_profiles up ON up.id = h.changed_by_user_id
        WHERE ${filter}
        ORDER BY h.created_at DESC
        LIMIT ${safeLimit}
      `);

      return res.rows.map((r) => ({
        id: r.id,
        batchId: r.batch_id,
        collegeSlug: r.college_slug,
        collegeName: r.college_name,
        selectedColleges: Array.isArray(r.selected_colleges) ? r.selected_colleges : [],
        previousMode: r.previous_mode,
        newMode: r.new_mode,
        previousMorningTime: r.previous_morning_time,
        newMorningTime: r.new_morning_time,
        previousAfternoonTime: r.previous_afternoon_time,
        newAfternoonTime: r.new_afternoon_time,
        timezone: r.timezone,
        changedByUserId: r.changed_by_user_id,
        changedByName: r.changed_by_name,
        reason: r.reason,
        effectiveFromIso: new Date(r.effective_from).toISOString(),
        createdAtIso: new Date(r.created_at).toISOString(),
      }));
    },

    async updateCollegeRules(input, actor, meta) {
      ensurePrincipalOrSuperAdmin(actor);
      const tz = assertValidTimeZone(input.timezone || TIMEZONE_DEFAULT);

      // If caller has explicit college assignments (non-group-wide), enforce scope
      if (actor.collegeSlugs.length > 0 && !actor.roles.includes("super_admin")) {
        for (const slug of input.collegeSlugs) {
          if (!actor.collegeSlugs.includes(slug)) {
            throw new AttendanceWorkflowError(
              "FORBIDDEN",
              `You are not authorized to change attendance rules for ${slug}.`,
            );
          }
        }
      }

      const times = effectiveDeadlinesForMode(
        input.mode,
        input.morningDeadlineTime ?? "12:00",
        input.afternoonDeadlineTime ?? "16:00",
      );
      if (times.morning >= times.afternoon) {
        throw new AttendanceWorkflowError(
          "VALIDATION_ERROR",
          "Afternoon deadline must be later than morning deadline.",
        );
      }

      const batchId = crypto.randomUUID();
      const now = new Date();

      const updatedIds: string[] = [];
      let notifiedAttendants = 0;

      await db.transaction(async (tx) => {
        const selectedCols = await tx
          .select({ id: colleges.id, slug: colleges.slug, name: colleges.name })
          .from(colleges)
          .where(inArray(colleges.slug, input.collegeSlugs))
          .orderBy(colleges.slug);

        if (selectedCols.length !== input.collegeSlugs.length) {
          throw new AttendanceWorkflowError("NOT_FOUND", "One or more selected colleges were not found.");
        }

        // Lock selected college rows only (unselected colleges are untouched!)
        for (const col of selectedCols) {
          await tx.execute(sql`SELECT id FROM public.colleges WHERE id = ${col.id}::uuid FOR UPDATE`);

          const [existing] = await tx
            .select()
            .from(collegeAttendanceRules)
            .where(eq(collegeAttendanceRules.collegeId, col.id))
            .limit(1);

          if (existing) {
            await tx
              .update(collegeAttendanceRules)
              .set({
                mode: input.mode,
                timezone: tz,
                morningDeadlineTime: times.morning,
                afternoonDeadlineTime: times.afternoon,
                effectiveFrom: now,
                updatedByUserId: actor.userId,
                notes: input.reason?.trim() || null,
              })
              .where(eq(collegeAttendanceRules.id, existing.id));
          } else {
            await tx.insert(collegeAttendanceRules).values({
              collegeId: col.id,
              mode: input.mode,
              timezone: tz,
              morningDeadlineTime: times.morning,
              afternoonDeadlineTime: times.afternoon,
              effectiveFrom: now,
              updatedByUserId: actor.userId,
              notes: input.reason?.trim() || null,
            });
          }

          // Append-only history row (preserves previous rules & audit trail)
          await tx.insert(attendanceRuleHistory).values({
            batchId,
            collegeId: col.id,
            selectedColleges: input.collegeSlugs,
            previousMode: existing?.mode ?? null,
            newMode: input.mode,
            previousMorningTime: existing?.morningDeadlineTime ?? null,
            newMorningTime: times.morning,
            previousAfternoonTime: existing?.afternoonDeadlineTime ?? null,
            newAfternoonTime: times.afternoon,
            timezone: tz,
            changedByUserId: actor.userId,
            reason: input.reason?.trim() || null,
            effectiveFrom: now,
          });

          // Notify ONLY active Attendants of this selected college (never other colleges!)
          const attendants = await tx.execute<{ user_id: string }>(sql`
            SELECT aa.user_id
            FROM public.attendant_assignments aa
            INNER JOIN public.user_role_assignments ura
              ON ura.user_id = aa.user_id AND ura.role::text = 'attendant' AND ura.is_active = true
            INNER JOIN public.user_profiles up
              ON up.id = aa.user_id AND up.account_status = 'active'
            WHERE aa.college_id = ${col.id}::uuid
              AND aa.is_active = true
          `);

          const modeDesc =
            input.mode === "flexible"
              ? "Flexible Attendance (manual confirmation & lock; edits require Principal approval)."
              : `${ATTENDANCE_MODE_LABELS[input.mode]} — Morning: ${times.morning}, Afternoon: ${times.afternoon} (${tz}).`;

          for (const att of attendants.rows) {
            const notif = await insertNotificationIdempotent(tx, {
              collegeId: col.id,
              recipientUserId: att.user_id,
              notificationType: "attendance_rule_changed",
              title: `Attendance Rule Updated — ${col.name}`,
              body: `The Principal updated attendance rules for ${col.name} to: ${modeDesc}${input.reason ? ` Note: ${input.reason}` : ""} Past locked sessions remain unchanged.`,
              idempotencyKey: `rule_change:${batchId}:${col.id}:${att.user_id}`,
              metadata: {
                batchId,
                collegeSlug: col.slug,
                mode: input.mode,
                morningDeadlineTime: times.morning,
                afternoonDeadlineTime: times.afternoon,
                timezone: tz,
              },
            });
            if (notif.created) notifiedAttendants += 1;
          }

          await tx.insert(auditLogs).values({
            requestId: meta.requestId,
            actorUserId: actor.userId,
            actorRole: actor.primaryRole,
            collegeId: col.id,
            action: "attendance.rule_updated",
            entityType: "college_attendance_rules",
            entityId: col.id,
            previousState: existing
              ? {
                  mode: existing.mode,
                  morningDeadlineTime: existing.morningDeadlineTime,
                  afternoonDeadlineTime: existing.afternoonDeadlineTime,
                  timezone: existing.timezone,
                }
              : null,
            newState: {
              batchId,
              selectedColleges: input.collegeSlugs,
              mode: input.mode,
              morningDeadlineTime: times.morning,
              afternoonDeadlineTime: times.afternoon,
              timezone: tz,
              reason: input.reason ?? null,
            },
            ipAddress: meta.ipAddress ?? null,
          });

          updatedIds.push(col.id);
        }
      });

      const rules = await Promise.all(updatedIds.map((id) => loadRuleForCollegeId(id)));
      return { batchId, rules, notifiedAttendants };
    },

    async getPrincipalOverview(params = {}) {
      const rules = await this.getCollegeRules();
      const filters = [sql`1 = 1`];
      if (params.collegeSlug) {
        filters.push(sql`col.slug = ${params.collegeSlug}::public.college_slug`);
      }
      if (params.date) {
        filters.push(sql`s.session_date = ${params.date}::date`);
      }
      if (params.status) {
        filters.push(sql`s.session_status = ${params.status}::public.attendance_session_status`);
      }
      const sessions = await loadSessionDetails(sql.join(filters, sql` AND `));
      const pendingRes = await db.execute<{ cnt: number }>(sql`
        SELECT COUNT(*)::int AS cnt FROM public.attendance_correction_requests WHERE status = 'pending'
      `);

      return {
        rules,
        sessions,
        attendanceNotGivenCount: sessions.filter((s) => s.sessionStatus === "attendance_not_given")
          .length,
        pendingCorrectionsCount: Number(pendingRes.rows[0]?.cnt ?? 0),
        lockedSessionsCount: sessions.filter(
          (s) => s.sessionStatus === "locked" || s.sessionStatus === "locked_after_correction",
        ).length,
        submittedSessionsCount: sessions.filter((s) => s.sessionStatus === "submitted").length,
      };
    },

    async listCorrectionRequests(params = {}) {
      const filters = [sql`1 = 1`];
      if (params.collegeSlug) {
        filters.push(sql`col.slug = ${params.collegeSlug}::public.college_slug`);
      }
      if (params.status) {
        filters.push(sql`acr.status = ${params.status}::public.attendance_correction_status`);
      }
      if (params.requesterUserId) {
        filters.push(sql`acr.requested_by_user_id = ${params.requesterUserId}::uuid`);
      }
      return loadCorrectionItems(sql.join(filters, sql` AND `));
    },

    async decideCorrectionRequest(requestId, input, actor, meta) {
      ensurePrincipalOrSuperAdmin(actor);
      const now = new Date();

      await db.transaction(async (tx) => {
        const [req] = await tx
          .select()
          .from(attendanceCorrectionRequests)
          .where(eq(attendanceCorrectionRequests.id, requestId))
          .limit(1);
        if (!req) {
          throw new AttendanceWorkflowError("NOT_FOUND", "Correction request not found.");
        }
        // Explicitly prevent self-approval even in hypothetical multi-role scenarios
        if (req.requestedByUserId === actor.userId) {
          throw new AttendanceWorkflowError(
            "FORBIDDEN",
            "Requesters cannot approve or reject their own attendance correction requests.",
          );
        }
        if (req.status !== "pending") {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            `This correction request is already ${req.status}.`,
          );
        }

        const isApprove = input.decision === "approve";
        await tx
          .update(attendanceCorrectionRequests)
          .set({
            status: isApprove ? "approved" : "rejected",
            decidedByUserId: actor.userId,
            decidedAt: now,
            decisionReason: input.decisionReason?.trim() || null,
            unlockedAt: isApprove ? now : null,
          })
          .where(eq(attendanceCorrectionRequests.id, requestId));

        await tx
          .update(attendanceSessions)
          .set({
            sessionStatus: isApprove ? "reopened_for_correction" : "correction_rejected",
            activeCorrectionRequestId: isApprove ? requestId : null,
          })
          .where(eq(attendanceSessions.id, req.sessionId));

        await insertNotificationIdempotent(tx, {
          collegeId: req.collegeId,
          recipientUserId: req.requestedByUserId,
          notificationType: isApprove
            ? "attendance_correction_approved"
            : "attendance_correction_rejected",
          title: isApprove
            ? `Correction Approved (${req.sessionDate} ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]})`
            : `Correction Rejected (${req.sessionDate} ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]})`,
          body: isApprove
            ? "The Principal approved your correction request. This session is temporarily unlocked for editing and will relock upon saving."
            : `The Principal rejected your correction request.${input.decisionReason ? ` Reason: ${input.decisionReason}` : ""}`,
          idempotencyKey: `correction_decision:${requestId}:${input.decision}`,
          metadata: {
            requestId,
            sessionId: req.sessionId,
            sessionDate: req.sessionDate,
            sessionSlot: req.sessionSlot,
            decision: input.decision,
          },
        });

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: actor.primaryRole,
          collegeId: req.collegeId,
          action: isApprove
            ? "attendance.correction_approved"
            : "attendance.correction_rejected",
          entityType: "attendance_correction_requests",
          entityId: requestId,
          newState: {
            sessionId: req.sessionId,
            decision: input.decision,
            decisionReason: input.decisionReason ?? null,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      const items = await loadCorrectionItems(sql`acr.id = ${requestId}::uuid`);
      return items[0]!;
    },

    async getAttendantDashboard(actor, dateParam) {
      const attendant = ensureAttendantWithCollege(actor);
      const rule = await loadRuleForCollegeId(attendant.collegeId);
      const targetDate = dateParam?.trim() || getLocalDateString(new Date(), rule.timezone);

      const secRes = await db.execute<{
        section_id: string;
        section_label: string;
        class_id: string;
        class_name: string;
        course_id: string;
        course_title: string;
        student_count: number;
      }>(sql`
        SELECT
          sec.id AS section_id,
          sec.label AS section_label,
          cl.id AS class_id,
          cl.name AS class_name,
          cr.id AS course_id,
          cr.title AS course_title,
          (
            SELECT COUNT(*)::int FROM public.student_enrollments se
            WHERE se.section_id = sec.id AND se.status = 'enrolled'
          ) AS student_count
        FROM public.sections sec
        INNER JOIN public.classes cl ON cl.id = sec.class_id
        INNER JOIN public.courses cr ON cr.id = cl.course_id
        WHERE cl.college_id = ${attendant.collegeId}::uuid
        ORDER BY cr.title ASC, cl.name ASC, sec.label ASC
      `);

      const daySessions = await loadSessionDetails(
        sql`s.college_id = ${attendant.collegeId}::uuid AND s.session_date = ${targetDate}::date`,
      );

      const myRequests = await this.listCorrectionRequests({
        collegeSlug: attendant.collegeSlug,
        requesterUserId: actor.userId,
      });

      const unreadRes = await db.execute<{ cnt: number }>(sql`
        SELECT COUNT(*)::int AS cnt FROM public.notifications
        WHERE recipient_user_id = ${actor.userId}::uuid AND read_at IS NULL
      `);

      return {
        college: {
          id: attendant.collegeId,
          slug: attendant.collegeSlug,
          name: attendant.collegeName,
        },
        rule,
        date: targetDate,
        sections: secRes.rows.map((s) => ({
          sectionId: s.section_id,
          sectionLabel: s.section_label,
          classId: s.class_id,
          className: s.class_name,
          courseId: s.course_id,
          courseTitle: s.course_title,
          studentCount: Number(s.student_count),
          morningSession:
            daySessions.find((ds) => ds.sectionId === s.section_id && ds.sessionSlot === "morning") ??
            null,
          afternoonSession:
            daySessions.find(
              (ds) => ds.sectionId === s.section_id && ds.sessionSlot === "afternoon",
            ) ?? null,
        })),
        myCorrectionRequests: myRequests,
        unreadNotifications: Number(unreadRes.rows[0]?.cnt ?? 0),
      };
    },

    async getSectionRoster(actor, sectionId, sessionDate, sessionSlot) {
      const attendant = ensureAttendantWithCollege(actor);

      const secRes = await db.execute<{
        section_id: string;
        section_label: string;
        class_id: string;
        class_name: string;
        course_id: string;
        course_title: string;
        college_id: string;
        college_slug: CollegeSlug;
      }>(sql`
        SELECT
          sec.id AS section_id,
          sec.label AS section_label,
          cl.id AS class_id,
          cl.name AS class_name,
          cr.id AS course_id,
          cr.title AS course_title,
          col.id AS college_id,
          col.slug AS college_slug
        FROM public.sections sec
        INNER JOIN public.classes cl ON cl.id = sec.class_id
        INNER JOIN public.courses cr ON cr.id = cl.course_id
        INNER JOIN public.colleges col ON col.id = cl.college_id
        WHERE sec.id = ${sectionId}::uuid
        LIMIT 1
      `);
      const sec = secRes.rows[0];
      if (!sec) throw new AttendanceWorkflowError("NOT_FOUND", "Section not found.");
      if (sec.college_id !== attendant.collegeId) {
        throw new AttendanceWorkflowError(
          "FORBIDDEN",
          "Attendants can only access sections belonging to their assigned college.",
        );
      }

      let existingSession: AttendanceSessionDetail | null = null;
      if (sessionDate && sessionSlot) {
        const list = await loadSessionDetails(
          sql`s.section_id = ${sectionId}::uuid AND s.session_date = ${sessionDate}::date AND s.session_slot = ${sessionSlot}::public.attendance_session_slot`,
        );
        existingSession = list[0] ?? null;
      }

      const rosterRes = await db.execute<{
        student_id: string;
        admission_number: string;
        roll_number: string | null;
        full_name: string;
        status: AttendanceStatus | null;
        remarks: string | null;
      }>(sql`
        SELECT
          sp.id AS student_id,
          sp.admission_number,
          se.roll_number,
          sp.full_name,
          sar.status,
          sar.remarks
        FROM public.student_enrollments se
        INNER JOIN public.student_profiles sp ON sp.id = se.student_id
        LEFT JOIN public.student_attendance_records sar
          ON sar.student_id = sp.id AND sar.session_id = ${existingSession?.id ?? null}::uuid
        WHERE se.section_id = ${sectionId}::uuid
          AND se.status = 'enrolled'
        ORDER BY se.roll_number ASC NULLS LAST, sp.full_name ASC
      `);

      return {
        section: {
          sectionId: sec.section_id,
          sectionLabel: sec.section_label,
          classId: sec.class_id,
          className: sec.class_name,
          courseId: sec.course_id,
          courseTitle: sec.course_title,
          collegeSlug: sec.college_slug,
        },
        existingSession,
        students: rosterRes.rows.map((r) => ({
          studentId: r.student_id,
          admissionNumber: r.admission_number,
          rollNumber: r.roll_number,
          fullName: r.full_name,
          status: r.status,
          remarks: r.remarks,
        })),
      };
    },

    async saveAttendanceSession(actor, input, meta) {
      const attendant = ensureAttendantWithCollege(actor);
      const now = new Date();
      let sessionId = "";
      let notificationsCreated = 0;

      await db.transaction(async (tx) => {
        // Verify section, class, course belong strictly to the Attendant's college!
        const [secCheck] = await tx
          .select({
            sectionId: sections.id,
            classId: classes.id,
            courseId: classes.courseId,
            collegeId: classes.collegeId,
          })
          .from(sections)
          .innerJoin(classes, eq(classes.id, sections.classId))
          .where(eq(sections.id, input.sectionId))
          .limit(1);

        if (!secCheck) throw new AttendanceWorkflowError("NOT_FOUND", "Section not found.");
        if (
          secCheck.collegeId !== attendant.collegeId ||
          secCheck.classId !== input.classId ||
          secCheck.courseId !== input.courseId
        ) {
          throw new AttendanceWorkflowError(
            "FORBIDDEN",
            "Cross-college or mismatched section/class/course attendance submission is prohibited.",
          );
        }

        const rule = await loadRuleForCollegeId(attendant.collegeId, tx);
        const deadlines = effectiveDeadlinesForMode(
          rule.mode,
          rule.morningDeadlineTime,
          rule.afternoonDeadlineTime,
        );
        const deadlineAt =
          rule.mode === "flexible"
            ? null
            : computeZonedDeadlineUtc(
                input.sessionDate,
                input.sessionSlot === "morning" ? deadlines.morning : deadlines.afternoon,
                rule.timezone,
              );

        // Enforce deadline for fixed & custom modes (before opening/mutating)
        if (deadlineAt && now.getTime() >= deadlineAt.getTime()) {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            `The ${ATTENDANCE_SESSION_SLOT_LABELS[input.sessionSlot]} attendance deadline (${rule.timezone}) has passed. Request Principal approval if correction is required.`,
          );
        }

        const [existing] = await tx
          .select()
          .from(attendanceSessions)
          .where(
            and(
              eq(attendanceSessions.sectionId, input.sectionId),
              eq(attendanceSessions.sessionDate, input.sessionDate),
              eq(attendanceSessions.sessionSlot, input.sessionSlot),
            ),
          )
          .limit(1);

        if (existing) {
          const editableStatuses = new Set<AttendanceSessionStatus>(["not_submitted", "draft", "submitted"]);
          if (!editableStatuses.has(existing.sessionStatus)) {
            throw new AttendanceWorkflowError(
              "CONFLICT",
              `This session is currently '${existing.sessionStatus}' and cannot be edited without Principal correction approval.`,
            );
          }
          if (existing.sessionStatus === "submitted" && rule.mode === "flexible") {
            throw new AttendanceWorkflowError(
              "CONFLICT",
              "Submitted flexible sessions are locked. Request Principal approval to make edits.",
            );
          }
        }

        const targetStatus: AttendanceSessionStatus =
          input.action === "draft"
            ? "draft"
            : rule.mode === "flexible"
              ? "locked"
              : "submitted";

        if (existing) {
          sessionId = existing.id;
          await tx
            .update(attendanceSessions)
            .set({
              attendantUserId: actor.userId,
              sessionStatus: targetStatus,
              ruleModeSnapshot: rule.mode,
              timezone: rule.timezone,
              deadlineAt,
              submittedAt: input.action === "submit" ? now : existing.submittedAt,
              confirmedAt:
                input.action === "submit" && rule.mode === "flexible" ? now : existing.confirmedAt,
              lockedAt:
                input.action === "submit" && rule.mode === "flexible" ? now : existing.lockedAt,
              lockedByUserId:
                input.action === "submit" && rule.mode === "flexible"
                  ? actor.userId
                  : existing.lockedByUserId,
              markedAt: now,
            })
            .where(eq(attendanceSessions.id, existing.id));
        } else {
          const [created] = await tx
            .insert(attendanceSessions)
            .values({
              collegeId: attendant.collegeId,
              courseId: input.courseId,
              classId: input.classId,
              sectionId: input.sectionId,
              subjectId: input.subjectId ?? null,
              facultyId: null,
              attendantUserId: actor.userId,
              sessionDate: input.sessionDate,
              periodLabel: input.sessionSlot === "morning" ? "Morning" : "Afternoon",
              sessionSlot: input.sessionSlot,
              sessionStatus: targetStatus,
              timezone: rule.timezone,
              ruleModeSnapshot: rule.mode,
              deadlineAt,
              submittedAt: input.action === "submit" ? now : null,
              confirmedAt: input.action === "submit" && rule.mode === "flexible" ? now : null,
              lockedAt: input.action === "submit" && rule.mode === "flexible" ? now : null,
              lockedByUserId:
                input.action === "submit" && rule.mode === "flexible" ? actor.userId : null,
              markedAt: now,
            })
            .returning({ id: attendanceSessions.id });
          sessionId = created!.id;
        }

        // Validate every student belongs to the Attendant's college & upsert attendance record
        const studentIds = input.records.map((r) => r.studentId);
        const studentRows = await tx
          .select({
            id: studentProfiles.id,
            userId: studentProfiles.userId,
            collegeId: studentProfiles.collegeId,
          })
          .from(studentProfiles)
          .where(inArray(studentProfiles.id, studentIds));
        const studentMap = new Map(studentRows.map((s) => [s.id, s]));

        for (const rec of input.records) {
          const st = studentMap.get(rec.studentId);
          if (!st || st.collegeId !== attendant.collegeId) {
            throw new AttendanceWorkflowError(
              "FORBIDDEN",
              "One or more student IDs do not belong to your assigned college.",
            );
          }

          await tx.execute(sql`
            INSERT INTO public.student_attendance_records (
              session_id, student_id, college_id, course_id, status,
              marked_by_faculty_id, marked_by_user_id, remarks, marked_at
            )
            VALUES (
              ${sessionId}::uuid,
              ${rec.studentId}::uuid,
              ${attendant.collegeId}::uuid,
              ${input.courseId}::uuid,
              ${rec.status}::public.attendance_status,
              NULL,
              ${actor.userId}::uuid,
              ${rec.remarks ?? null},
              ${now.toISOString()}::timestamptz
            )
            ON CONFLICT (session_id, student_id, course_id)
            DO UPDATE SET
              status = EXCLUDED.status,
              marked_by_user_id = EXCLUDED.marked_by_user_id,
              remarks = EXCLUDED.remarks,
              marked_at = EXCLUDED.marked_at,
              updated_at = now()
          `);

          // Only notify students marked ABSENT on submitted sessions — deduplicated!
          if (input.action === "submit" && rec.status === "absent" && st.userId) {
            const notif = await insertNotificationIdempotent(tx, {
              collegeId: attendant.collegeId,
              recipientUserId: st.userId,
              notificationType: "attendance_absent",
              title: `Marked Absent — ${ATTENDANCE_SESSION_SLOT_LABELS[input.sessionSlot]} (${input.sessionDate})`,
              body: `You were marked absent for the ${ATTENDANCE_SESSION_SLOT_LABELS[input.sessionSlot]} session on ${input.sessionDate}. Contact your college office if you believe this is an error.`,
              idempotencyKey: `absence:${sessionId}:${rec.studentId}:initial`,
              metadata: {
                sessionId,
                sessionDate: input.sessionDate,
                sessionSlot: input.sessionSlot,
                status: "absent",
              },
            });
            if (notif.created) notificationsCreated += 1;
          }
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "attendant",
          collegeId: attendant.collegeId,
          action:
            input.action === "draft" ? "attendance.session_saved_draft" : "attendance.session_submitted",
          entityType: "attendance_sessions",
          entityId: sessionId,
          newState: {
            sessionDate: input.sessionDate,
            sessionSlot: input.sessionSlot,
            status: targetStatus,
            ruleMode: rule.mode,
            recordCount: input.records.length,
            notificationsCreated,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      const details = await loadSessionDetails(sql`s.id = ${sessionId}::uuid`);
      return { session: details[0]!, notificationsCreated };
    },

    async requestCorrection(actor, input, meta) {
      const attendant = ensureAttendantWithCollege(actor);
      let requestId = "";

      await db.transaction(async (tx) => {
        const [session] = await tx
          .select()
          .from(attendanceSessions)
          .where(eq(attendanceSessions.id, input.sessionId))
          .limit(1);
        if (!session) throw new AttendanceWorkflowError("NOT_FOUND", "Attendance session not found.");
        if (session.collegeId !== attendant.collegeId) {
          throw new AttendanceWorkflowError(
            "FORBIDDEN",
            "Attendants cannot request corrections for another college's attendance session.",
          );
        }
        if (!session.sessionSlot) {
          throw new AttendanceWorkflowError(
            "VALIDATION_ERROR",
            "Correction workflow applies to Morning/Afternoon attendant sessions.",
          );
        }
        if (session.sessionStatus === "reopened_for_correction") {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            "This session is already unlocked for correction.",
          );
        }
        if (session.sessionStatus === "correction_requested") {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            "A correction request is already pending for this session.",
          );
        }

        const [created] = await tx
          .insert(attendanceCorrectionRequests)
          .values({
            collegeId: session.collegeId,
            sessionId: session.id,
            sessionDate: session.sessionDate,
            sessionSlot: session.sessionSlot,
            requestedByUserId: actor.userId,
            reason: input.reason.trim(),
            status: "pending",
          })
          .returning({ id: attendanceCorrectionRequests.id });
        requestId = created!.id;

        await tx
          .update(attendanceSessions)
          .set({
            sessionStatus: "correction_requested",
            activeCorrectionRequestId: requestId,
          })
          .where(eq(attendanceSessions.id, session.id));

        // Notify active Principal(s) of pending correction request
        const principals = await tx.execute<{ user_id: string }>(sql`
          SELECT ura.user_id
          FROM public.user_role_assignments ura
          INNER JOIN public.user_profiles up ON up.id = ura.user_id
          WHERE ura.role::text = 'principal'
            AND ura.is_active = true
            AND up.account_status = 'active'
        `);
        for (const p of principals.rows) {
          await insertNotificationIdempotent(tx, {
            collegeId: session.collegeId,
            recipientUserId: p.user_id,
            notificationType: "attendance_correction_requested",
            title: `Correction Approval Needed (${session.sessionDate})`,
            body: `An attendant requested correction approval for the ${ATTENDANCE_SESSION_SLOT_LABELS[session.sessionSlot]} session on ${session.sessionDate}. Reason: ${input.reason.trim()}`,
            idempotencyKey: `correction_req:${requestId}:${p.user_id}`,
            metadata: {
              requestId,
              sessionId: session.id,
              collegeSlug: attendant.collegeSlug,
              sessionDate: session.sessionDate,
              sessionSlot: session.sessionSlot,
            },
          });
        }

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "attendant",
          collegeId: session.collegeId,
          action: "attendance.correction_requested",
          entityType: "attendance_correction_requests",
          entityId: requestId,
          newState: {
            sessionId: session.id,
            sessionDate: session.sessionDate,
            sessionSlot: session.sessionSlot,
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      const items = await loadCorrectionItems(sql`acr.id = ${requestId}::uuid`);
      return items[0]!;
    },

    async applyApprovedCorrection(actor, requestId, input, meta) {
      const attendant = ensureAttendantWithCollege(actor);
      const now = new Date();
      let sessionId = "";
      let correctionsRecorded = 0;
      let notificationsCreated = 0;

      await db.transaction(async (tx) => {
        const [req] = await tx
          .select()
          .from(attendanceCorrectionRequests)
          .where(eq(attendanceCorrectionRequests.id, requestId))
          .limit(1);
        if (!req) {
          throw new AttendanceWorkflowError("NOT_FOUND", "Correction request not found.");
        }
        if (req.collegeId !== attendant.collegeId) {
          throw new AttendanceWorkflowError(
            "FORBIDDEN",
            "Cannot apply corrections for another college.",
          );
        }
        if (req.status !== "approved") {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            `Correction request must be approved before editing (current status: ${req.status}).`,
          );
        }

        const [session] = await tx
          .select()
          .from(attendanceSessions)
          .where(eq(attendanceSessions.id, req.sessionId))
          .limit(1);
        if (
          !session ||
          session.sessionStatus !== "reopened_for_correction" ||
          session.activeCorrectionRequestId !== requestId
        ) {
          throw new AttendanceWorkflowError(
            "CONFLICT",
            "Session is not currently unlocked under this correction approval.",
          );
        }
        sessionId = session.id;

        const studentIds = input.records.map((r) => r.studentId);
        const studentRows = await tx
          .select({
            id: studentProfiles.id,
            userId: studentProfiles.userId,
            collegeId: studentProfiles.collegeId,
          })
          .from(studentProfiles)
          .where(inArray(studentProfiles.id, studentIds));
        const studentMap = new Map(studentRows.map((s) => [s.id, s]));

        for (const rec of input.records) {
          const st = studentMap.get(rec.studentId);
          if (!st || st.collegeId !== attendant.collegeId) {
            throw new AttendanceWorkflowError(
              "FORBIDDEN",
              "One or more student IDs do not belong to your assigned college.",
            );
          }

          const [existingRec] = await tx
            .select()
            .from(studentAttendanceRecords)
            .where(
              and(
                eq(studentAttendanceRecords.sessionId, session.id),
                eq(studentAttendanceRecords.studentId, rec.studentId),
                eq(studentAttendanceRecords.courseId, session.courseId),
              ),
            )
            .limit(1);

          if (existingRec) {
            if (existingRec.status !== rec.status) {
              await tx.insert(attendanceCorrections).values({
                attendanceRecordId: existingRec.id,
                previousStatus: existingRec.status,
                newStatus: rec.status,
                reason: input.reason.trim(),
                correctedByFacultyId: null,
                correctedByUserId: actor.userId,
                correctionRequestId: requestId,
                sessionId: session.id,
                isClassTeacherCorrection: false,
              });
              correctionsRecorded += 1;

              await tx
                .update(studentAttendanceRecords)
                .set({
                  status: rec.status,
                  markedByUserId: actor.userId,
                  remarks: rec.remarks ?? existingRec.remarks,
                  markedAt: now,
                })
                .where(eq(studentAttendanceRecords.id, existingRec.id));

              if (st.userId) {
                if (rec.status === "absent") {
                  const notif = await insertNotificationIdempotent(tx, {
                    collegeId: session.collegeId,
                    recipientUserId: st.userId,
                    notificationType: "attendance_absent",
                    title: `Attendance Corrected — Marked Absent (${req.sessionDate})`,
                    body: `Your ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]} attendance on ${req.sessionDate} was updated to Absent following Principal-approved correction.`,
                    idempotencyKey: `absence:${session.id}:${rec.studentId}:corr:${requestId}`,
                    metadata: {
                      sessionId: session.id,
                      requestId,
                      sessionDate: req.sessionDate,
                      sessionSlot: req.sessionSlot,
                      previousStatus: existingRec.status,
                      newStatus: rec.status,
                    },
                  });
                  if (notif.created) notificationsCreated += 1;
                } else if (existingRec.status === "absent") {
                  const notif = await insertNotificationIdempotent(tx, {
                    collegeId: session.collegeId,
                    recipientUserId: st.userId,
                    notificationType: "attendance_correction_updated",
                    title: `Attendance Corrected — Absence Cleared (${req.sessionDate})`,
                    body: `Your ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]} attendance on ${req.sessionDate} was corrected from Absent to ${rec.status}.`,
                    idempotencyKey: `absence_cleared:${session.id}:${rec.studentId}:corr:${requestId}`,
                    metadata: {
                      sessionId: session.id,
                      requestId,
                      sessionDate: req.sessionDate,
                      sessionSlot: req.sessionSlot,
                      previousStatus: existingRec.status,
                      newStatus: rec.status,
                    },
                  });
                  if (notif.created) notificationsCreated += 1;
                }
              }
            }
          } else {
            await tx.insert(studentAttendanceRecords).values({
              sessionId: session.id,
              studentId: rec.studentId,
              collegeId: session.collegeId,
              courseId: session.courseId,
              status: rec.status,
              markedByFacultyId: null,
              markedByUserId: actor.userId,
              remarks: rec.remarks ?? null,
              markedAt: now,
            });
            correctionsRecorded += 1;
            if (rec.status === "absent" && st.userId) {
              const notif = await insertNotificationIdempotent(tx, {
                collegeId: session.collegeId,
                recipientUserId: st.userId,
                notificationType: "attendance_absent",
                title: `Marked Absent — ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]} (${req.sessionDate})`,
                body: `Your ${ATTENDANCE_SESSION_SLOT_LABELS[req.sessionSlot]} attendance on ${req.sessionDate} was recorded as Absent following Principal-approved correction.`,
                idempotencyKey: `absence:${session.id}:${rec.studentId}:corr:${requestId}`,
                metadata: { sessionId: session.id, requestId, sessionDate: req.sessionDate, sessionSlot: req.sessionSlot },
              });
              if (notif.created) notificationsCreated += 1;
            }
          }
        }

        // Single-use unlock: immediately relock session & complete request!
        await tx
          .update(attendanceSessions)
          .set({
            sessionStatus: "locked_after_correction",
            relockedAt: now,
            lockedAt: now,
            lockedByUserId: actor.userId,
            activeCorrectionRequestId: null,
          })
          .where(eq(attendanceSessions.id, session.id));

        await tx
          .update(attendanceCorrectionRequests)
          .set({ status: "completed", relockedAt: now })
          .where(eq(attendanceCorrectionRequests.id, requestId));

        await tx.insert(auditLogs).values({
          requestId: meta.requestId,
          actorUserId: actor.userId,
          actorRole: "attendant",
          collegeId: session.collegeId,
          action: "attendance.correction_applied_and_relocked",
          entityType: "attendance_sessions",
          entityId: session.id,
          newState: {
            requestId,
            correctionsRecorded,
            notificationsCreated,
            finalStatus: "locked_after_correction",
          },
          ipAddress: meta.ipAddress ?? null,
        });
      });

      const details = await loadSessionDetails(sql`s.id = ${sessionId}::uuid`);
      return { session: details[0]!, correctionsRecorded, notificationsCreated };
    },

    async getStudentDailySessions(actor, params = {}) {
      if (!actor.student) return [];
      const studentId = actor.student.id;
      const sectionId = actor.student.activeEnrollment?.sectionId ?? null;
      if (!sectionId) return [];

      const filters = [sql`s.section_id = ${sectionId}::uuid`];
      if (params.fromDate) filters.push(sql`s.session_date >= ${params.fromDate}::date`);
      if (params.toDate) filters.push(sql`s.session_date <= ${params.toDate}::date`);

      const res = await db.execute<{
        session_id: string;
        session_date: string;
        session_slot: AttendanceSessionSlot | null;
        period_label: string;
        session_status: AttendanceSessionStatus;
        course_title: string;
        student_status: AttendanceStatus | null;
        remarks: string | null;
      }>(sql`
        SELECT
          s.id AS session_id,
          s.session_date::text AS session_date,
          s.session_slot,
          s.period_label,
          s.session_status,
          cr.title AS course_title,
          sar.status AS student_status,
          sar.remarks
        FROM public.attendance_sessions s
        INNER JOIN public.courses cr ON cr.id = s.course_id
        LEFT JOIN public.student_attendance_records sar
          ON sar.session_id = s.id AND sar.student_id = ${studentId}::uuid
        WHERE ${sql.join(filters, sql` AND `)}
          AND s.session_status <> 'draft'::public.attendance_session_status
        ORDER BY s.session_date DESC, s.session_slot ASC NULLS LAST
        LIMIT 120
      `);

      return res.rows.map((r) => ({
        sessionId: r.session_id,
        sessionDate: r.session_date,
        sessionSlot: r.session_slot,
        periodLabel: r.period_label,
        sessionStatus: r.session_status,
        courseTitle: r.course_title,
        studentStatus:
          r.session_status === "attendance_not_given" ? null : r.student_status,
        remarks: r.remarks,
        notice:
          r.session_status === "attendance_not_given"
            ? "Attendance Not Given for this session. You are NOT marked absent."
            : null,
      }));
    },

    async processDueAttendanceDeadlines(now = new Date()): Promise<DeadlineProcessorResult> {
      const rules = await this.getCollegeRules();
      let autoLockedSubmitted = 0;
      let markedDraftAsNotGiven = 0;
      let createdMissingAsNotGiven = 0;
      let collegesScanned = 0;

      for (const rule of rules) {
        if (rule.mode === "flexible") continue;
        collegesScanned += 1;

        const localDate = getLocalDateString(now, rule.timezone);
        const deadlines = effectiveDeadlinesForMode(
          rule.mode,
          rule.morningDeadlineTime,
          rule.afternoonDeadlineTime,
        );

        await db.transaction(async (tx) => {
          // 1. Auto-lock any submitted sessions past their stored deadline_at (handles missed/delayed Cron runs!)
          const lockedRes = await tx.execute<{ id: string }>(sql`
            UPDATE public.attendance_sessions
            SET
              session_status = 'locked'::public.attendance_session_status,
              auto_locked = true,
              locked_at = ${now.toISOString()}::timestamptz,
              updated_at = now()
            WHERE college_id = ${rule.collegeId}::uuid
              AND session_status = 'submitted'::public.attendance_session_status
              AND deadline_at IS NOT NULL
              AND deadline_at <= ${now.toISOString()}::timestamptz
            RETURNING id
          `);
          autoLockedSubmitted += lockedRes.rows.length;

          // 2. Mark unconfirmed drafts past deadline as ATTENDANCE_NOT_GIVEN (NEVER marks students absent!)
          const draftRes = await tx.execute<{ id: string }>(sql`
            UPDATE public.attendance_sessions
            SET
              session_status = 'attendance_not_given'::public.attendance_session_status,
              auto_locked = true,
              locked_at = ${now.toISOString()}::timestamptz,
              updated_at = now()
            WHERE college_id = ${rule.collegeId}::uuid
              AND session_status IN ('draft'::public.attendance_session_status, 'not_submitted'::public.attendance_session_status)
              AND deadline_at IS NOT NULL
              AND deadline_at <= ${now.toISOString()}::timestamptz
            RETURNING id
          `);
          markedDraftAsNotGiven += draftRes.rows.length;

          // 3. For each slot whose deadline has passed today, insert ATTENDANCE_NOT_GIVEN for missing sections
          const activeSections = await tx.execute<{
            section_id: string;
            class_id: string;
            course_id: string;
          }>(sql`
            SELECT sec.id AS section_id, cl.id AS class_id, cl.course_id
            FROM public.sections sec
            INNER JOIN public.classes cl ON cl.id = sec.class_id
            WHERE cl.college_id = ${rule.collegeId}::uuid
          `);

          const slots: Array<{ slot: AttendanceSessionSlot; hhmm: string; label: string }> = [
            { slot: "morning", hhmm: deadlines.morning, label: "Morning" },
            { slot: "afternoon", hhmm: deadlines.afternoon, label: "Afternoon" },
          ];

          for (const s of slots) {
            const deadlineUtc = computeZonedDeadlineUtc(localDate, s.hhmm, rule.timezone);
            if (now.getTime() < deadlineUtc.getTime()) continue;

            for (const sec of activeSections.rows) {
              const inserted = await tx.execute<{ id: string }>(sql`
                INSERT INTO public.attendance_sessions (
                  college_id, course_id, class_id, section_id,
                  faculty_id, attendant_user_id,
                  session_date, period_label, session_slot, session_status,
                  timezone, rule_mode_snapshot, deadline_at, auto_locked, locked_at
                )
                VALUES (
                  ${rule.collegeId}::uuid,
                  ${sec.course_id}::uuid,
                  ${sec.class_id}::uuid,
                  ${sec.section_id}::uuid,
                  NULL,
                  NULL,
                  ${localDate}::date,
                  ${s.label},
                  ${s.slot}::public.attendance_session_slot,
                  'attendance_not_given'::public.attendance_session_status,
                  ${rule.timezone},
                  ${rule.mode}::public.attendance_mode,
                  ${deadlineUtc.toISOString()}::timestamptz,
                  true,
                  ${now.toISOString()}::timestamptz
                )
                ON CONFLICT (section_id, session_date, session_slot) WHERE session_slot IS NOT NULL
                DO NOTHING
                RETURNING id
              `);
              createdMissingAsNotGiven += inserted.rows.length;
            }
          }

          if (
            lockedRes.rows.length > 0 ||
            draftRes.rows.length > 0 ||
            createdMissingAsNotGiven > 0
          ) {
            await tx.insert(auditLogs).values({
              requestId: `cron-${crypto.randomUUID()}`,
              actorUserId: null,
              actorRole: null,
              collegeId: rule.collegeId,
              action: "attendance.deadline_cron_processed",
              entityType: "college_attendance_rules",
              entityId: rule.collegeId,
              newState: {
                localDate,
                mode: rule.mode,
                timezone: rule.timezone,
                autoLockedSubmitted: lockedRes.rows.length,
                markedDraftAsNotGiven: draftRes.rows.length,
              },
            });
          }
        });
      }

      return {
        processedAtIso: now.toISOString(),
        autoLockedSubmitted,
        markedDraftAsNotGiven,
        createdMissingAsNotGiven,
        collegesScanned,
      };
    },
  };
}
