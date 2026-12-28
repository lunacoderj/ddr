"use client";

import { ApiClientError } from "@ddr/api-client";
import type { NotificationItem } from "@ddr/contracts";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SoftButton, SoftCard } from "@/components/SoftUi";
import { useAuth } from "@/lib/auth-context";

export function NotificationsPanel({ title = "Notifications" }: { title?: string }) {
  const { apiClient } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!apiClient) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.listMyNotifications({ limit: 30 });
      setItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markOne(id: string) {
    if (!apiClient) return;
    try {
      await apiClient.markNotificationRead(id);
      await load();
    } catch {
      // keep UI honest
    }
  }

  async function markAll() {
    if (!apiClient) return;
    try {
      await apiClient.markAllNotificationsRead();
      await load();
    } catch {
      // keep UI honest
    }
  }

  return (
    <SoftCard className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
          <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
          {title}
          {unreadCount > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-on-primary">
              {unreadCount} new
            </span>
          ) : null}
        </h2>
        <div className="flex items-center gap-2">
          {unreadCount > 0 ? (
            <SoftButton type="button" onClick={() => void markAll()}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read
            </SoftButton>
          ) : null}
          <SoftButton type="button" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </SoftButton>
        </div>
      </div>

      {error ? <p className="mt-3 text-xs text-error">{error}</p> : null}
      {loading ? (
        <p className="mt-3 text-xs text-on-surface-variant">Loading notifications...</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-xs text-on-surface-variant">No notifications yet.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-2xl p-3.5 text-sm ${
                n.isRead
                  ? "soft-inset opacity-85"
                  : "border border-primary/30 bg-accent-container/40"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-bold text-on-surface">{n.title}</p>
                {!n.isRead ? (
                  <button
                    type="button"
                    onClick={() => void markOne(n.id)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Mark read
                  </button>
                ) : (
                  <span className="text-[11px] text-on-surface-variant">Read</span>
                )}
              </div>
              <p className="mt-1 text-xs leading-5 text-on-surface-variant">{n.body}</p>
              <p className="mt-1 text-[11px] text-on-surface-variant">
                {new Date(n.createdAtIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
              </p>
            </li>
          ))}
        </ul>
      )}
    </SoftCard>
  );
}
