"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  ATTENDANCE_MODE_LABELS,
  ATTENDANCE_SESSION_SLOT_LABELS,
  ATTENDANCE_SESSION_STATUS_LABELS,
  COLLEGE_LABELS,
  COLLEGE_SLUGS,
  type AttendanceCorrectionRequestItem,
  type AttendanceMode,
  type AttendanceRuleHistoryItem,
  type AttendanceSessionDetail,
  type CollegeAttendanceRule,
  type CollegeSlug,
} from "@ddr/contracts";
import { AlertTriangle, CheckCircle2, History, RefreshCw, SlidersHorizontal, XCircle } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ElevatedCard, SoftButton, SoftCard, SoftInput, SoftSelect } from "@/components/SoftUi";
import { NotificationsPanel } from "@/components/portal/NotificationsPanel";
import { useAuth } from "@/lib/auth-context";

function errText(err: unknown): string {
  return err instanceof ApiClientError ? err.message : "Unable to complete request.";
}

export function PrincipalAttendancePortal() {
  const { apiClient } = useAuth();
  const [rules, setRules] = useState<CollegeAttendanceRule[]>([]);
  const [sessions, setSessions] = useState<AttendanceSessionDetail[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequestItem[]>([]);
  const [history, setHistory] = useState<AttendanceRuleHistoryItem[]>([]);
  const [counts, setCounts] = useState({
    notGiven: 0,
    pendingCorrections: 0,
    locked: 0,
    submitted: 0,
  });

  const [selectedColleges, setSelectedColleges] = useState<CollegeSlug[]>(["paramedical"]);
  const [mode, setMode] = useState<AttendanceMode>("flexible");
  const [morningTime, setMorningTime] = useState("12:00");
  const [afternoonTime, setAfternoonTime] = useState("16:00");
  const [reason, setReason] = useState("");
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!apiClient) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, cr, hist] = await Promise.all([
        apiClient.getPrincipalAttendanceOverview(),
        apiClient.listAttendanceCorrectionRequests(),
        apiClient.getAttendanceRuleHistory({ limit: 25 }),
      ]);
      setRules(ov.data.rules);
      setSessions(ov.data.sessions);
      setCounts({
        notGiven: ov.data.attendanceNotGivenCount,
        pendingCorrections: ov.data.pendingCorrectionsCount,
        locked: ov.data.lockedSessionsCount,
        submitted: ov.data.submittedSessionsCount,
      });
      setCorrections(cr.data);
      setHistory(hist.data);
    } catch (err) {
      setError(errText(err));
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function toggleCollege(slug: CollegeSlug) {
    setSelectedColleges((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  }

  async function handleSaveRules(e: FormEvent) {
    e.preventDefault();
    if (!apiClient || selectedColleges.length === 0) {
      setError("Select at least one college before saving attendance settings.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.updateAttendanceRules({
        collegeSlugs: selectedColleges,
        mode,
        timezone: "Asia/Kolkata",
        ...(mode === "custom_deadlines"
          ? { morningDeadlineTime: morningTime, afternoonDeadlineTime: afternoonTime }
          : {}),
        reason: reason.trim() || undefined,
      });
      setNotice(
        `Updated attendance rules for ${selectedColleges.map((c) => COLLEGE_LABELS[c]).join(", ")}. Notified ${res.data.notifiedAttendants} affected attendant(s). Historical locked sessions remain unchanged.`,
      );
      setReason("");
      await loadAll();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(requestId: string, decision: "approve" | "reject") {
    if (!apiClient) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiClient.decideAttendanceCorrectionRequest(requestId, {
        decision,
        decisionReason: decisionNote[requestId]?.trim() || undefined,
      });
      setNotice(
        decision === "approve"
          ? "Correction request approved. That single session is now unlocked for editing and will relock after saving."
          : "Correction request rejected. Session remains locked.",
      );
      await loadAll();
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
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Principal Attendance Management
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-on-surface sm:text-2xl">
            College Rules, Approvals &amp; Daily Oversight
          </h2>
        </div>
        <SoftButton type="button" onClick={() => void loadAll()}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </SoftButton>
      </div>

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ElevatedCard accentTone="amber" className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">Attendance Not Given</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{counts.notGiven}</p>
          <p className="mt-0.5 text-[11px] text-on-surface-variant">Never marks students absent</p>
        </ElevatedCard>
        <ElevatedCard accentTone="purple" className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">Pending Corrections</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{counts.pendingCorrections}</p>
        </ElevatedCard>
        <ElevatedCard accentTone="teal" className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">Locked Sessions</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{counts.locked}</p>
        </ElevatedCard>
        <ElevatedCard accentTone="blue" className="p-4">
          <p className="text-xs font-semibold text-on-surface-variant">Submitted (Pre-Lock)</p>
          <p className="font-mono-tabular mt-1 text-2xl font-bold text-on-surface">{counts.submitted}</p>
        </ElevatedCard>
      </div>

      {/* Active Rules Per College */}
      <div className="grid gap-4 md:grid-cols-3">
        {rules.map((r) => (
          <SoftCard key={r.collegeId} className="p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              {COLLEGE_LABELS[r.collegeSlug]}
            </p>
            <p className="mt-1 text-sm font-bold text-on-surface">
              {ATTENDANCE_MODE_LABELS[r.mode]}
            </p>
            <p className="mt-1 text-xs text-on-surface-variant">
              {r.mode === "flexible"
                ? "Manual confirm & lock. No auto-deadline."
                : `Morning: ${r.morningDeadlineTime} · Afternoon: ${r.afternoonDeadlineTime} (${r.timezone})`}
            </p>
          </SoftCard>
        ))}
      </div>

      {/* Rule Switch Form */}
      <ElevatedCard accentTone="purple" className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-base font-bold text-on-surface">
          <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
          Update Attendance Mode (1, 2, or All 3 Colleges)
        </h3>
        <form onSubmit={handleSaveRules} className="mt-4 space-y-4">
          <div>
            <p className="mb-2 text-xs font-semibold text-on-surface">Select Target College(s)</p>
            <div className="flex flex-wrap gap-3">
              {COLLEGE_SLUGS.map((slug) => (
                <label
                  key={slug}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs font-semibold"
                >
                  <input
                    type="checkbox"
                    checked={selectedColleges.includes(slug)}
                    onChange={() => toggleCollege(slug)}
                  />
                  {COLLEGE_LABELS[slug]}
                </label>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs font-semibold text-on-surface lg:col-span-2">
              Attendance Mode
              <SoftSelect
                value={mode}
                onChange={(e) => setMode(e.target.value as AttendanceMode)}
                className="mt-1"
              >
                <option value="flexible">Option 1 — Flexible Attendance</option>
                <option value="fixed_deadlines">Option 2 — Fixed Deadlines (12:00 PM / 4:00 PM IST)</option>
                <option value="custom_deadlines">Option 3 — Principal-Defined Deadlines</option>
              </SoftSelect>
            </label>

            {mode === "custom_deadlines" ? (
              <>
                <label className="block text-xs font-semibold text-on-surface">
                  Morning Deadline (IST)
                  <SoftInput
                    type="time"
                    value={morningTime}
                    onChange={(e) => setMorningTime(e.target.value)}
                    className="mt-1"
                    required
                  />
                </label>
                <label className="block text-xs font-semibold text-on-surface">
                  Afternoon Deadline (IST)
                  <SoftInput
                    type="time"
                    value={afternoonTime}
                    onChange={(e) => setAfternoonTime(e.target.value)}
                    className="mt-1"
                    required
                  />
                </label>
              </>
            ) : null}
          </div>

          <label className="block text-xs font-semibold text-on-surface">
            Audit Reason (Optional)
            <SoftInput
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why the attendance mode is being updated..."
              className="mt-1"
            />
          </label>

          <SoftButton type="submit" disabled={busy || selectedColleges.length === 0}>
            {busy ? "Saving..." : "Apply Rules & Notify Affected Attendants"}
          </SoftButton>
        </form>
      </ElevatedCard>

      {/* Correction Requests Queue */}
      <SoftCard className="p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-on-surface">
          <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
          Correction Approval Requests ({corrections.length})
        </h3>
        {loading ? (
          <p className="mt-3 text-xs text-on-surface-variant">Loading requests...</p>
        ) : corrections.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant">No correction requests recorded.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {corrections.map((cr) => (
              <li key={cr.id} className="soft-inset rounded-2xl p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-on-surface">
                      {COLLEGE_LABELS[cr.collegeSlug]} · {cr.courseTitle} — {cr.className} ({cr.sectionLabel})
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {cr.sessionDate} · {ATTENDANCE_SESSION_SLOT_LABELS[cr.sessionSlot]} · Requested by {cr.requestedByName}
                    </p>
                  </div>
                  <span className="rounded-full bg-accent-container px-2.5 py-0.5 text-xs font-semibold capitalize">
                    {cr.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-on-surface">{cr.reason}</p>
                {cr.status === "pending" ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <SoftInput
                      placeholder="Optional approval / rejection note..."
                      value={decisionNote[cr.id] ?? ""}
                      onChange={(e) =>
                        setDecisionNote((prev) => ({ ...prev, [cr.id]: e.target.value }))
                      }
                      className="sm:flex-1"
                    />
                    <div className="flex gap-2">
                      <SoftButton
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDecision(cr.id, "approve")}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Approve &amp; Unlock
                      </SoftButton>
                      <SoftButton
                        type="button"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleDecision(cr.id, "reject")}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Reject
                      </SoftButton>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SoftCard>

      {/* Recent Sessions Oversight */}
      <SoftCard className="p-5">
        <h3 className="text-base font-bold text-on-surface">
          Recent Morning &amp; Afternoon Sessions ({sessions.length})
        </h3>
        {sessions.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant">No attendance sessions recorded yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {sessions.slice(0, 20).map((s) => (
              <li
                key={s.id}
                className="soft-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-bold text-on-surface">
                    {COLLEGE_LABELS[s.collegeSlug]} · {s.className} ({s.sectionLabel})
                  </span>
                  <span className="ml-2 text-on-surface-variant">
                    {s.sessionDate} · {s.sessionSlot ? ATTENDANCE_SESSION_SLOT_LABELS[s.sessionSlot] : "Legacy"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {s.sessionStatus !== "attendance_not_given" ? (
                    <span className="font-mono-tabular text-on-surface-variant">
                      P:{s.presentCount} A:{s.absentCount} L:{s.lateCount} E:{s.excusedCount}
                    </span>
                  ) : null}
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      s.sessionStatus === "attendance_not_given"
                        ? "bg-warning-container text-on-warning-container"
                        : "bg-surface-container-lowest text-on-surface"
                    }`}
                  >
                    {ATTENDANCE_SESSION_STATUS_LABELS[s.sessionStatus]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SoftCard>

      {/* Append-Only Rule Change History */}
      <SoftCard className="p-5">
        <h3 className="flex items-center gap-2 text-base font-bold text-on-surface">
          <History className="h-4 w-4 text-primary" aria-hidden="true" />
          Rule Change History (Append-Only)
        </h3>
        {history.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant">No attendance rule changes logged yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {history.slice(0, 15).map((h) => (
              <li key={h.id} className="soft-inset rounded-xl p-3">
                <span className="font-bold text-on-surface">{COLLEGE_LABELS[h.collegeSlug]}</span>:{" "}
                {h.previousMode ? ATTENDANCE_MODE_LABELS[h.previousMode] : "Default"} →{" "}
                <span className="font-semibold text-primary">{ATTENDANCE_MODE_LABELS[h.newMode]}</span>{" "}
                ({h.newMorningTime} / {h.newAfternoonTime} {h.timezone}) ·{" "}
                {new Date(h.createdAtIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </li>
            ))}
          </ul>
        )}
      </SoftCard>

      <NotificationsPanel title="Principal Notifications" />
    </div>
  );
}
