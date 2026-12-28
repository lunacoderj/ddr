"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  COLLEGE_LABELS,
  FEEDBACK_CATEGORY_LABELS,
  ROLE_LABELS,
  type FeedbackPriority,
  type FeedbackStatus,
  type FeedbackTicketDetail,
} from "@ddr/contracts";
import { formatDateIst } from "@ddr/utils";
import { ArrowLeft, Download, Paperclip, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorState, LoadingState, PageHeader } from "@/components/StatusStates";
import { useToast } from "@/components/Toast";
import { SELECT_CLASS, StatusBadge, TEXTAREA_CLASS } from "@/components/students/student-ui";
import { useAdminAuth } from "@/lib/admin-auth-context";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Request failed.";
}

export function FeedbackDetailView({ ticketId }: { ticketId: string }) {
  const { getApiClient, accessToken } = useAdminAuth();
  const { showToast } = useToast();

  const [ticket, setTicket] = useState<FeedbackTicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<FeedbackStatus>("open");
  const [priority, setPriority] = useState<FeedbackPriority>("normal");
  const [auditNote, setAuditNote] = useState("");
  const [busy, setBusy] = useState(false);

  const loadTicket = useCallback(async () => {
    const client = getApiClient();
    if (!client) return;
    setLoading(true);
    setError(null);
    try {
      const res = await client.adminFeedbackGetTicket(ticketId);
      setTicket(res.data);
      setStatus(res.data.status);
      setPriority(res.data.priority);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [getApiClient, ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  async function handleReply(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client || !reply.trim()) return;
    setBusy(true);
    try {
      const res = await client.adminFeedbackReplyTicket(ticketId, { body: reply.trim() });
      setTicket(res.data);
      setStatus(res.data.status);
      setReply("");
      showToast("Reply sent and recorded in append-only thread.", "success");
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusUpdate(e: FormEvent) {
    e.preventDefault();
    const client = getApiClient();
    if (!client) return;
    setBusy(true);
    try {
      const res = await client.adminFeedbackUpdateStatus(ticketId, {
        status,
        priority,
        reason: auditNote.trim() || undefined,
      });
      setTicket(res.data);
      setAuditNote("");
      showToast("Ticket status/priority updated and audited.", "success");
    } catch (err) {
      showToast(formatError(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(attachmentId: string, filename: string) {
    const client = getApiClient();
    if (!client || !accessToken) return;
    try {
      const url = client.feedbackDownloadAttachmentUrl(attachmentId);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      showToast(formatError(err), "error");
    }
  }

  if (loading) return <LoadingState label="Loading support ticket..." />;
  if (error || !ticket) {
    return (
      <ErrorState
        description={error ?? "Support ticket not found."}
        onRetry={() => void loadTicket()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Feedback & Support", href: "/feedback" },
          { label: ticket.ticketNumber },
        ]}
        title={ticket.subject}
        description={`${ticket.userName} · ${ticket.userRole === "faculty" ? "Faculty (Historical)" : ROLE_LABELS[ticket.userRole]}${
          ticket.collegeSlug ? ` · ${COLLEGE_LABELS[ticket.collegeSlug]}` : ""
        } · ${FEEDBACK_CATEGORY_LABELS[ticket.category]}`}
        actions={
          <Link
            href="/feedback"
            className="soft-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Inbox
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Conversation Thread */}
        <section className="space-y-4">
          <article className="soft-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono-tabular text-xs font-bold text-primary">
                {ticket.ticketNumber}
              </p>
              <StatusBadge status={ticket.status} />
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-on-surface">
              {ticket.description}
            </p>
            <p className="mt-3 text-xs text-on-surface-variant">
              Opened {formatDateIst(ticket.createdAtIso)}
            </p>
          </article>

          <div className="space-y-3">
            <h2 className="text-sm font-bold text-on-surface">
              Conversation History ({ticket.messages.length}) — Append-Only
            </h2>
            {ticket.messages.length === 0 ? (
              <p className="soft-inset rounded-xl p-4 text-xs text-on-surface-variant">
                No replies yet. Send a Super Admin response below.
              </p>
            ) : (
              ticket.messages.map((m) => (
                <article
                  key={m.id}
                  className={`rounded-2xl p-4 ${
                    m.senderRole === "super_admin"
                      ? "border border-primary/25 bg-accent-container/40"
                      : "soft-card"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-on-surface">
                      {m.senderName ?? "Authorized User"} · {m.senderRole === "faculty" ? "Faculty (Historical)" : ROLE_LABELS[m.senderRole]}
                    </span>
                    <span className="text-on-surface-variant">
                      {formatDateIst(m.createdAtIso)}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-on-surface">
                    {m.body}
                  </p>
                </article>
              ))
            )}
          </div>

          <form onSubmit={handleReply} className="soft-card space-y-3 rounded-2xl p-5">
            <label htmlFor="admin-reply" className="block text-sm font-bold text-on-surface">
              Send Official Response
            </label>
            <textarea
              id="admin-reply"
              required
              rows={4}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Write a helpful response visible to the submitting user..."
              className={TEXTAREA_CLASS}
            />
            <button
              type="submit"
              disabled={busy || !reply.trim()}
              className="soft-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {busy ? "Sending..." : "Send Reply"}
            </button>
          </form>
        </section>

        {/* Status & Attachments */}
        <aside className="space-y-4">
          <form onSubmit={handleStatusUpdate} className="soft-card space-y-4 rounded-2xl p-5">
            <h2 className="text-sm font-bold text-on-surface">Ticket Governance</h2>
            <div>
              <label htmlFor="ticket-status" className="mb-1 block text-xs font-semibold text-on-surface-variant">
                Status
              </label>
              <select
                id="ticket-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
                className={SELECT_CLASS}
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_for_user">Waiting for User</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label htmlFor="ticket-priority" className="mb-1 block text-xs font-semibold text-on-surface-variant">
                Priority
              </label>
              <select
                id="ticket-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as FeedbackPriority)}
                className={SELECT_CLASS}
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="ticket-note" className="mb-1 block text-xs font-semibold text-on-surface-variant">
                Audit Note (optional)
              </label>
              <textarea
                id="ticket-note"
                rows={2}
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="Reason for status/priority change..."
                className={TEXTAREA_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="soft-btn-secondary inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
            >
              Update Status & Priority
            </button>
          </form>

          <section className="soft-card space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface">
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              Private Attachments ({ticket.attachments.length})
            </h2>
            {ticket.attachments.length === 0 ? (
              <p className="text-xs text-on-surface-variant">No attachments uploaded.</p>
            ) : (
              <ul className="space-y-2">
                {ticket.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="soft-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {att.originalFilename}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        {att.mimeType} · {(att.fileSizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownload(att.id, att.originalFilename)}
                      className="soft-btn-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
