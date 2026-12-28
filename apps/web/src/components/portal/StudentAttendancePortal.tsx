"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  ATTENDANCE_SESSION_SLOT_LABELS,
  ATTENDANCE_SESSION_STATUS_LABELS,
  type AttendanceSessionSlot,
  type AttendanceSessionStatus,
  type AttendanceStatus,
} from "@ddr/contracts";
import { CalendarCheck2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SoftButton, SoftCard } from "@/components/SoftUi";
import { NotificationsPanel } from "@/components/portal/NotificationsPanel";
import { useAuth } from "@/lib/auth-context";

type DailySession = {
  sessionId: string;
  sessionDate: string;
  sessionSlot: AttendanceSessionSlot | null;
  periodLabel: string;
  sessionStatus: AttendanceSessionStatus;
  courseTitle: string;
  studentStatus: AttendanceStatus | null;
  remarks: string | null;
  notice: string | null;
};

export function StudentAttendancePortal() {
  const { apiClient } = useAuth();
  const [items, setItems] = useState<DailySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!apiClient) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getStudentDailyAttendance();
      setItems(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load daily attendance.");
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <SoftCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
            <CalendarCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
            My Morning &amp; Afternoon Attendance
          </h2>
          <SoftButton type="button" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </SoftButton>
        </div>

        {error ? <p className="mt-3 text-xs text-error">{error}</p> : null}
        {loading ? (
          <p className="mt-3 text-xs text-on-surface-variant">Loading sessions...</p>
        ) : items.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant">
            No daily attendance sessions recorded yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {items.map((item) => (
              <li
                key={item.sessionId}
                className="soft-inset flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3.5 text-sm"
              >
                <div>
                  <p className="font-bold text-on-surface">
                    {item.sessionDate} ·{" "}
                    {item.sessionSlot
                      ? ATTENDANCE_SESSION_SLOT_LABELS[item.sessionSlot]
                      : item.periodLabel}
                  </p>
                  <p className="text-xs text-on-surface-variant">{item.courseTitle}</p>
                  {item.notice ? (
                    <p className="mt-1 text-xs font-semibold text-warning">{item.notice}</p>
                  ) : null}
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${
                    item.sessionStatus === "attendance_not_given"
                      ? "bg-warning-container text-on-warning-container"
                      : item.studentStatus === "absent"
                        ? "bg-error-container text-on-error-container"
                        : item.studentStatus === "present"
                          ? "bg-success-container text-on-success-container"
                          : "bg-surface-container-lowest text-on-surface"
                  }`}
                >
                  {item.sessionStatus === "attendance_not_given"
                    ? ATTENDANCE_SESSION_STATUS_LABELS.attendance_not_given
                    : item.studentStatus ?? "Pending"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SoftCard>

      <NotificationsPanel title="Attendance & Campus Notifications" />
    </div>
  );
}
