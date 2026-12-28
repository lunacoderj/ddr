"use client";

import { ApiClientError } from "@ddr/api-client";
import {
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
  type FeedbackTicketDetail,
  type FeedbackTicketSummary,
} from "@ddr/contracts";
import { ArrowLeft, MessageSquareText, Paperclip, Plus, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ElevatedCard,
  SoftButton,
  SoftCard,
  SoftInput,
  SoftSelect,
  SoftTextarea,
  softButtonClasses,
} from "@/components/SoftUi";
import { useAuth } from "@/lib/auth-context";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Request failed.";
}

export default function SupportTicketsPage() {
  const router = useRouter();
  const { user, apiClient, isLoading } = useAuth();

  const [tickets, setTickets] = useState<FeedbackTicketSummary[]>([]);
  const [selected, setSelected] = useState<FeedbackTicketDetail | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form
  const [category, setCategory] = useState<FeedbackCategory>("general_feedback");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  const isEligible = Boolean(
    user?.roles.includes("student") || user?.roles.includes("attendant"),
  );

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  const loadTickets = useCallback(async () => {
    if (!apiClient || !isEligible) return;
    setLoadingList(true);
    try {
      const res = await apiClient.feedbackListMyTickets({ limit: 50 });
      setTickets(res.data.items);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoadingList(false);
    }
  }, [apiClient, isEligible]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function openTicket(id: string) {
    if (!apiClient) return;
    setError(null);
    try {
      const res = await apiClient.feedbackGetMyTicket(id);
      setSelected(res.data);
    } catch (err) {
      setError(formatError(err));
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!apiClient) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await apiClient.feedbackCreateTicket({
        category,
        subject: subject.trim(),
        description: description.trim(),
      });
      let detail = res.data;
      if (file) {
        await apiClient.feedbackUploadAttachment(detail.id, file);
        const refreshed = await apiClient.feedbackGetMyTicket(detail.id);
        detail = refreshed.data;
      }
      setSubject("");
      setDescription("");
      setFile(null);
      setSelected(detail);
      setNotice(`Support ticket ${detail.ticketNumber} submitted.`);
      await loadTickets();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReply(e: FormEvent) {
    e.preventDefault();
    if (!apiClient || !selected || !reply.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.feedbackReplyMyTicket(selected.id, { body: reply.trim() });
      setSelected(res.data);
      setReply("");
      await loadTickets();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-[960px] px-4 py-12 text-sm text-on-surface-variant">
        Verifying session...
      </div>
    );
  }

  if (!isEligible) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12">
        <ElevatedCard accentTone="rose">
          <h1 className="text-xl font-bold text-on-surface">Student &amp; Attendant Support Only</h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            Support tickets are submitted by Student and Attendant accounts. Super Admins manage all
            tickets (including historical Faculty records) inside the dedicated Admin Console under
            Feedback &amp; Support.
          </p>
          <Link href={user.portalPath} className={`${softButtonClasses("primary", "md")} mt-4`}>
            Back to Portal
          </Link>
        </ElevatedCard>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            Private Support Inbox
          </p>
          <h1 className="mt-1 text-2xl font-bold text-on-surface sm:text-3xl">
            Feedback &amp; Support
          </h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Only you and authorized Super Admins can view or reply to your submitted tickets.
          </p>
        </div>
        <Link href={user.portalPath} className={softButtonClasses("secondary", "md")}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Portal
        </Link>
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

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1.2fr]">
        <div className="space-y-6">
          <ElevatedCard accentTone="purple" className="p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-on-surface">
              <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              New Support Ticket
            </h2>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="fb-cat" className="mb-1 block text-xs font-semibold text-on-surface">
                  Category
                </label>
                <SoftSelect
                  id="fb-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                >
                  {(Object.keys(FEEDBACK_CATEGORY_LABELS) as FeedbackCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {FEEDBACK_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </SoftSelect>
              </div>
              <div>
                <label htmlFor="fb-subj" className="mb-1 block text-xs font-semibold text-on-surface">
                  Subject
                </label>
                <SoftInput
                  id="fb-subj"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your issue or feedback"
                />
              </div>
              <div>
                <label htmlFor="fb-desc" className="mb-1 block text-xs font-semibold text-on-surface">
                  Description
                </label>
                <SoftTextarea
                  id="fb-desc"
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe details clearly (10+ characters)..."
                />
              </div>
              <div>
                <label htmlFor="fb-file" className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  Optional Private Attachment (PNG/JPEG/WebP/PDF/TXT, max 5 MB)
                </label>
                <input
                  id="fb-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-on-surface-variant"
                />
              </div>
              <SoftButton type="submit" disabled={busy} className="w-full">
                {busy ? "Submitting..." : "Submit Ticket"}
              </SoftButton>
            </form>
          </ElevatedCard>

          <SoftCard className="p-5">
            <h2 className="text-sm font-bold text-on-surface">
              My Tickets ({tickets.length})
            </h2>
            {loadingList ? (
              <p className="mt-3 text-xs text-on-surface-variant">Loading your tickets...</p>
            ) : tickets.length === 0 ? (
              <p className="mt-3 text-xs text-on-surface-variant">
                You have not submitted any tickets yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {tickets.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => void openTicket(t.id)}
                      className={`w-full rounded-xl p-3 text-left transition-colors ${
                        selected?.id === t.id
                          ? "bg-accent-container/60 ring-1 ring-primary"
                          : "soft-inset hover:bg-surface-container"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-tabular font-bold text-primary">
                          {t.ticketNumber}
                        </span>
                        <span className="rounded-full bg-surface-container-lowest px-2 py-0.5 font-semibold capitalize">
                          {t.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-1 text-sm font-semibold text-on-surface">
                        {t.subject}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SoftCard>
        </div>

        <SoftCard className="h-fit p-5">
          {!selected ? (
            <p className="py-10 text-center text-sm text-on-surface-variant">
              Select one of your tickets to view its conversation thread and send replies.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono-tabular text-xs font-bold text-primary">
                    {selected.ticketNumber}
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-on-surface">{selected.subject}</h2>
                </div>
                <span className="rounded-full bg-accent-container px-2.5 py-1 text-xs font-semibold capitalize text-on-accent-container">
                  {selected.status.replaceAll("_", " ")}
                </span>
              </div>
              <p className="soft-inset whitespace-pre-wrap rounded-xl p-3.5 text-sm leading-6 text-on-surface">
                {selected.description}
              </p>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Conversation ({selected.messages.length})
                </h3>
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-sm ${
                      m.senderRole === "super_admin"
                        ? "border border-primary/25 bg-accent-container/40"
                        : "soft-inset"
                    }`}
                  >
                    <p className="text-[11px] font-bold text-on-surface-variant">
                      {m.senderRole === "super_admin" ? "Super Admin" : "You"}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-on-surface">{m.body}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleReply} className="space-y-2.5">
                <SoftTextarea
                  rows={3}
                  required
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a follow-up message..."
                />
                <SoftButton type="submit" disabled={busy || !reply.trim()}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Send Reply
                </SoftButton>
              </form>
            </div>
          )}
        </SoftCard>
      </div>
    </div>
  );
}
