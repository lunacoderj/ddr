"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  ATTENDANCE_SESSION_STATUS_LABELS,
  COLLEGE_LABELS,
  type AttendanceCorrectionRequestItem,
  type AttendanceSessionDetail,
  type AttendanceSessionSlot,
  type AttendanceStatus,
  type CollegeAttendanceRule,
  type CollegeSlug,
} from "@ddr/contracts";
import { ClipboardCheck, Lock, RefreshCw, Send } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ElevatedCard, SoftButton, SoftCard, SoftInput, SoftTextarea } from "@/components/SoftUi";
import { NotificationsPanel } from "@/components/portal/NotificationsPanel";
import { useAuth } from "@/lib/auth-context";

type DashboardSection = {
  sectionId: string;
  sectionLabel: string;
  classId: string;
  className: string;
  courseId: string;
  courseTitle: string;
  studentCount: number;
  morningSession: AttendanceSessionDetail | null;
  afternoonSession: AttendanceSessionDetail | null;
};

type RosterStudent = {
  studentId: string;
  admissionNumber: string;
  rollNumber: string | null;
  fullName: string;
  status: AttendanceStatus | null;
  remarks: string | null;
};

function errText(err: unknown): string {
  return err instanceof ApiClientError ? err.message : "Unable to complete request.";
}

export function AttendantPortal() {
  const { apiClient } = useAuth();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [college, setCollege] = useState<{ slug: CollegeSlug; name: string } | null>(null);
  const [rule, setRule] = useState<CollegeAttendanceRule | null>(null);
  const [sections, setSections] = useState<DashboardSection[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequestItem[]>([]);

  // Active marking / correction state
  const [activeTarget, setActiveTarget] = useState<{
    section: DashboardSection;
    slot: AttendanceSessionSlot;
    existing: AttendanceSessionDetail | null;
    approvedCorrectionRequestId: string | null;
  } | null>(null);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [corrReason, setCorrReason] = useState("");
  const [corrSessionId, setCorrSessionId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!apiClient) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getAttendantDashboard(date);
      setCollege({ slug: res.data.college.slug, name: res.data.college.name });
      setRule(res.data.rule);
      setSections(res.data.sections);
      setCorrections(res.data.myCorrectionRequests);
    } catch (err) {
      setError(errText(err));
    } finally {
      setLoading(false);
    }
  }, [apiClient, date]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function openSession(
    section: DashboardSection,
    slot: AttendanceSessionSlot,
    existing: AttendanceSessionDetail | null,
  ) {
    if (!apiClient) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.getAttendantSectionRoster(section.sectionId, { date, slot });
      setRoster(res.data.students);
      const initial: Record<string, AttendanceStatus> = {};
      for (const st of res.data.students) {
        initial[st.studentId] = st.status ?? "present";
      }
      setMarks(initial);
      const approvedId =
        existing?.sessionStatus === "reopened_for_correction"
          ? existing.activeCorrectionRequestId
          : null;
      setActiveTarget({ section, slot, existing, approvedCorrectionRequestId: approvedId });
    } catch (err) {
      setError(errText(err));
    }
  }

  async function saveSession(action: "draft" | "submit") {
    if (!apiClient || !activeTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const records = roster.map((st) => ({
        studentId: st.studentId,
        status: marks[st.studentId] ?? "present",
      }));
      if (activeTarget.approvedCorrectionRequestId) {
        const res = await apiClient.applyAttendanceCorrection(
          activeTarget.approvedCorrectionRequestId,
          {
            records,
            reason: corrReason.trim() || "Principal-approved attendance correction",
            relockAfterSave: true,
          },
        );
        setNotice(
          `Correction applied (${res.data.correctionsRecorded} updated). Session relocked immediately.`,
        );
      } else {
        const res = await apiClient.saveAttendanceSession({
          sectionId: activeTarget.section.sectionId,
          courseId: activeTarget.section.courseId,
          classId: activeTarget.section.classId,
          sessionDate: date,
          sessionSlot: activeTarget.slot,
          action,
          records,
        });
        setNotice(
          action === "draft"
            ? "Draft saved. No absence notifications sent yet."
            : `Attendance submitted (${ATTENDANCE_SESSION_STATUS_LABELS[res.data.session.sessionStatus]}). ${res.data.notificationsCreated} absence notification(s) dispatched.`,
        );
      }
      setActiveTarget(null);
      setCorrReason("");
      await loadDashboard();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitCorrectionRequest(e: FormEvent) {
    e.preventDefault();
    if (!apiClient || !corrSessionId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.createAttendanceCorrectionRequest({
        sessionId: corrSessionId,
        reason: corrReason.trim(),
      });
      setNotice("Correction request sent to the Principal for approval (no OTP required).");
      setCorrSessionId(null);
      setCorrReason("");
      await loadDashboard();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            College-Isolated Attendant Dashboard
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-on-surface sm:text-2xl">
            {college ? COLLEGE_LABELS[college.slug] : "Assigned College"} — Daily Attendance
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <SoftInput
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Attendance date"
            className="w-auto"
          />
          <SoftButton type="button" onClick={() => void loadDashboard()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </SoftButton>
        </div>
      </div>

      {rule ? (
        <ElevatedCard accentTone="blue" className="p-4 text-sm">
          <p className="font-bold text-on-surface">
            Active Rule: {ATTENDANCE_MODE_LABELS[rule.mode]}
          </p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {rule.mode === "flexible"
              ? "Morning & Afternoon confirm and lock independently. Any edit after locking requires Principal approval (no OTP)."
              : `Morning deadline: ${rule.morningDeadlineTime} · Afternoon deadline: ${rule.afternoonDeadlineTime} (${rule.timezone}). Missed sessions become ATTENDANCE NOT GIVEN (never marked absent).`}
          </p>
        </ElevatedCard>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-2xl border border-error/40 bg-error-container px-4 py-3 text-sm text-on-error-container">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-2xl bg-success-container px-4 py-3 text-sm font-semibold text-on-success-container">
          {notice}
        </div>
      ) : null}

      {/* Sections List */}
      <SoftCard className="p-5">
        <h3 className="text-base font-bold text-on-surface">
          Morning &amp; Afternoon Sessions ({date})
        </h3>
        {loading ? (
          <p className="mt-3 text-xs text-on-surface-variant">Loading sections...</p>
        ) : sections.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant">
            No academic sections configured for your assigned college yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {sections.map((sec) => (
              <div key={sec.sectionId} className="soft-inset rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-on-surface">
                      {sec.courseTitle} — {sec.className} (Section {sec.sectionLabel})
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {sec.studentCount} enrolled student(s)
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(["morning", "afternoon"] as AttendanceSessionSlot[]).map((slot) => {
                    const sess = slot === "morning" ? sec.morningSession : sec.afternoonSession;
                    const statusLabel = sess
                      ? ATTENDANCE_SESSION_STATUS_LABELS[sess.sessionStatus]
                      : "Not Submitted";
                    const canMark =
                      !sess ||
                      sess.sessionStatus === "draft" ||
                      sess.sessionStatus === "not_submitted" ||
                      sess.sessionStatus === "reopened_for_correction" ||
                      (sess.sessionStatus === "submitted" && rule?.mode !== "flexible");
                    const canRequestCorrection =
                      sess &&
                      (sess.sessionStatus === "locked" ||
                        sess.sessionStatus === "locked_after_correction" ||
                        sess.sessionStatus === "correction_rejected" ||
                        sess.sessionStatus === "attendance_not_given");

                    return (
                      <div
                        key={slot}
                        className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-on-surface">
                            {ATTENDANCE_SESSION_SLOT_LABELS[slot]}
                          </span>
                          <span className="rounded-full bg-surface-container px-2 py-0.5 font-semibold">
                            {statusLabel}
                          </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {canMark ? (
                            <SoftButton
                              type="button"
                              onClick={() => void openSession(sec, slot, sess)}
                            >
                              {sess?.sessionStatus === "reopened_for_correction"
                                ? "Edit Approved Correction"
                                : sess
                                  ? "Open / Update"
                                  : "Mark Attendance"}
                            </SoftButton>
                          ) : null}
                          {canRequestCorrection && sess ? (
                            <SoftButton
                              type="button"
                              variant="secondary"
                              onClick={() => {
                                setCorrSessionId(sess.id);
                                setCorrReason("");
                              }}
                            >
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              Request Correction
                            </SoftButton>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </SoftCard>

      {/* Active Roster Editor */}
      {activeTarget ? (
        <ElevatedCard accentTone="purple" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-on-surface">
              {activeTarget.section.className} ({activeTarget.section.sectionLabel}) —{" "}
              {ATTENDANCE_SESSION_SLOT_LABELS[activeTarget.slot]} ({date})
            </h3>
            <button
              type="button"
              onClick={() => setActiveTarget(null)}
              className="text-xs font-semibold text-on-surface-variant hover:underline"
            >
              Close
            </button>
          </div>
          {roster.length === 0 ? (
            <p className="mt-3 text-xs text-on-surface-variant">
              No enrolled students found in this section.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {roster.map((st) => (
                <div
                  key={st.studentId}
                  className="soft-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-on-surface">{st.fullName}</p>
                    <p className="font-mono-tabular text-[11px] text-on-surface-variant">
                      {st.admissionNumber}
                      {st.rollNumber ? ` · Roll ${st.rollNumber}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["present", "absent", "late", "excused"] as AttendanceStatus[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setMarks((prev) => ({ ...prev, [st.studentId]: s }))}
                        className={`min-h-[34px] rounded-full px-3 text-xs font-semibold capitalize ${
                          marks[st.studentId] === s
                            ? s === "absent"
                              ? "bg-error text-on-error"
                              : "bg-primary text-on-primary"
                            : "bg-surface-container-lowest text-on-surface-variant"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {activeTarget.approvedCorrectionRequestId ? (
                <label className="mt-3 block text-xs font-semibold text-on-surface">
                  Correction Audit Note
                  <SoftInput
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="Summary of corrected records..."
                    className="mt-1"
                  />
                </label>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {!activeTarget.approvedCorrectionRequestId ? (
                  <SoftButton
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void saveSession("draft")}
                  >
                    Save Draft
                  </SoftButton>
                ) : null}
                <SoftButton
                  type="button"
                  disabled={busy}
                  onClick={() => void saveSession("submit")}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {activeTarget.approvedCorrectionRequestId
                    ? "Save Correction & Relock"
                    : rule?.mode === "flexible"
                      ? "Confirm & Lock Session"
                      : "Submit Attendance"}
                </SoftButton>
              </div>
            </div>
          )}
        </ElevatedCard>
      ) : null}

      {/* Correction Request Form (NO OTP) */}
      {corrSessionId ? (
        <ElevatedCard accentTone="amber" className="p-5">
          <h3 className="text-base font-bold text-on-surface">
            Request Principal Correction Approval (No OTP)
          </h3>
          <form onSubmit={submitCorrectionRequest} className="mt-3 space-y-3">
            <SoftTextarea
              required
              minLength={5}
              rows={3}
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder="Explain why this locked session needs correction..."
            />
            <div className="flex gap-2">
              <SoftButton type="submit" disabled={busy}>
                Submit Request
              </SoftButton>
              <SoftButton
                type="button"
                variant="secondary"
                onClick={() => setCorrSessionId(null)}
              >
                Cancel
              </SoftButton>
            </div>
          </form>
        </ElevatedCard>
      ) : null}

      {/* My Correction Requests */}
      {corrections.length > 0 ? (
        <SoftCard className="p-5">
          <h3 className="text-sm font-bold text-on-surface">My Correction Requests</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {corrections.map((c) => (
              <li key={c.id} className="soft-inset rounded-xl p-3">
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-on-surface">
                    {c.sessionDate} · {ATTENDANCE_SESSION_SLOT_LABELS[c.sessionSlot]} ({c.sectionLabel})
                  </span>
                  <span className="font-semibold capitalize text-primary">{c.status}</span>
                </div>
                <p className="mt-1 text-on-surface-variant">{c.reason}</p>
              </li>
            ))}
          </ul>
        </SoftCard>
      ) : null}

      <NotificationsPanel title="Attendant Notifications" />
    </div>
  );
}
