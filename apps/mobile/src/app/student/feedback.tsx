import {
  CreateFeedbackReplySchema,
  CreateFeedbackTicketSchema,
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
  type FeedbackPriority,
  type FeedbackTicketDetail,
  type FeedbackTicketSummary,
} from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractStudentError, useStudentApi } from "@/hooks/use-student-api";
import {
  formatDisplayDateTime,
  getFeedbackPriorityLabel,
  getFeedbackStatusMeta,
} from "@/lib/student-portal";

const CATEGORY_KEYS = Object.keys(FEEDBACK_CATEGORY_LABELS) as FeedbackCategory[];
const PRIORITIES: FeedbackPriority[] = ["low", "normal", "high", "urgent"];

type ViewMode = "list" | "create" | "detail";

export default function StudentFeedbackScreen() {
  const { theme, soft, font } = useAppTheme();
  const { runStudentRequest } = useStudentApi();

  const [view, setView] = useState<ViewMode>("list");
  const [tickets, setTickets] = useState<FeedbackTicketSummary[]>([]);
  const [selected, setSelected] = useState<FeedbackTicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create form state
  const [category, setCategory] = useState<FeedbackCategory>("general_feedback");
  const [priority, setPriority] = useState<FeedbackPriority>("normal");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");

  // Reply state
  const [replyBody, setReplyBody] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadTickets = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await runStudentRequest((c) => c.feedbackListMyTickets({ page: 1, limit: 30 }));
      setTickets(res.data.items);
    } catch (err) {
      setError(extractStudentError(err, "Unable to load support tickets.").message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [runStudentRequest]);

  useEffect(() => {
    void loadTickets(false);
  }, [loadTickets]);

  const openTicket = async (id: string) => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await runStudentRequest((c) => c.feedbackGetMyTicket(id));
      setSelected(res.data);
      setReplyBody("");
      setView("detail");
    } catch (err) {
      setError(extractStudentError(err, "Unable to open ticket details.").message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (busy) return;
    setError(null);
    setSuccess(null);
    const parsed = CreateFeedbackTicketSchema.safeParse({
      category,
      subject: subject.trim(),
      description: description.trim(),
      priority,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please complete the ticket form.");
      return;
    }

    setBusy(true);
    try {
      const res = await runStudentRequest((c) => c.feedbackCreateTicket(parsed.data));
      setSubject("");
      setDescription("");
      setCategory("general_feedback");
      setPriority("normal");
      setSelected(res.data);
      setSuccess(`Ticket ${res.data.ticketNumber} submitted successfully.`);
      setView("detail");
      void loadTickets(true);
    } catch (err) {
      setError(extractStudentError(err, "Unable to submit ticket. Please retry.").message);
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async () => {
    if (!selected || busy) return;
    setError(null);
    setSuccess(null);
    const parsed = CreateFeedbackReplySchema.safeParse({ body: replyBody.trim() });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Reply cannot be empty.");
      return;
    }
    setBusy(true);
    try {
      const res = await runStudentRequest((c) => c.feedbackReplyMyTicket(selected.id, parsed.data));
      setSelected(res.data);
      setReplyBody("");
      setSuccess("Reply sent.");
      void loadTickets(true);
    } catch (err) {
      setError(extractStudentError(err, "Unable to send reply. Please retry.").message);
    } finally {
      setBusy(false);
    }
  };

  const handleBack = () => {
    if (view !== "list") {
      setError(null);
      setSuccess(null);
      setView("list");
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/student/more" as never);
  };

  const inputStyle = {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: soft.surfaceInset,
    color: theme.colors.onSurface,
    fontSize: 14,
    ...font("bodyRegular"),
  };

  return (
    <ScreenContainer
      refreshing={view === "list" ? refreshing : false}
      onRefresh={view === "list" ? () => void loadTickets(true) : undefined}
      keyboardShouldPersistTaps="handled"
      gap={16}
      fixedHeader={
        <CurvedHero
          title={
            view === "create"
              ? "New Ticket"
              : view === "detail" && selected
                ? selected.ticketNumber
                : "Feedback & Support"
          }
          subtitle="Private, owner-scoped support tickets and feedback."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {error ? <StatusBanner tone="error" text={error} /> : null}
        {success ? <StatusBanner tone="success" text={success} /> : null}

        {view === "list" ? (
          <>
            <AppButton
              label="Submit Feedback / Support Ticket"
              icon="add-comment"
              onPress={() => {
                setError(null);
                setSuccess(null);
                setView("create");
              }}
            />

            {loading && tickets.length === 0 ? (
              <LoadingSkeleton count={3} />
            ) : tickets.length === 0 ? (
              <EmptyState
                icon="support-agent"
                tone="violet"
                title="No tickets submitted yet"
                description="Use the button above to share feedback, report an attendance or fee question, or request technical help."
              />
            ) : (
              <View style={{ gap: 10 }}>
                {tickets.map((t) => {
                  const st = getFeedbackStatusMeta(t.status);
                  return (
                    <Pressable
                      key={t.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ticket ${t.ticketNumber}: ${t.subject}`}
                      onPress={() => void openTicket(t.id)}
                    >
                      <AppCard tone="pure" style={{ padding: 15, gap: 6 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyBold") }}>
                            {t.ticketNumber}
                          </Text>
                          <StatusPill label={st.label} tone={st.tone} compact />
                        </View>
                        <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
                          {t.subject}
                        </Text>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                          <StatusPill label={FEEDBACK_CATEGORY_LABELS[t.category]} tone="info" compact />
                          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, ...font("bodyRegular") }}>
                            {t.messagesCount} msg · {formatDisplayDateTime(t.updatedAtIso)}
                          </Text>
                        </View>
                      </AppCard>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        ) : view === "create" ? (
          <AppCard tone="pure" style={{ padding: 18, gap: 12 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
              Category
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {CATEGORY_KEYS.map((cat) => {
                const active = category === cat;
                return (
                  <Pressable
                    key={cat}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCategory(cat)}
                    disabled={busy}
                    style={{
                      minHeight: 40,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: active ? theme.accent.container : soft.surfaceInset,
                      borderWidth: active ? 1 : 0,
                      borderColor: theme.colors.primary,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: active ? theme.accent.onContainer : theme.colors.onSurfaceVariant,
                        ...font(active ? "bodyBold" : "bodyMedium"),
                      }}
                    >
                      {FEEDBACK_CATEGORY_LABELS[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
              Priority
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setPriority(p)}
                    disabled={busy}
                    style={{
                      flex: 1,
                      minHeight: 42,
                      borderRadius: 12,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: active ? theme.accent.container : soft.surfaceInset,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: active ? theme.accent.onContainer : theme.colors.onSurfaceVariant,
                        ...font(active ? "bodyBold" : "bodyMedium"),
                      }}
                    >
                      {getFeedbackPriorityLabel(p)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              style={inputStyle}
              placeholder="Subject (min 4 characters)"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Ticket subject"
              value={subject}
              onChangeText={setSubject}
              maxLength={200}
              editable={!busy}
            />
            <TextInput
              style={{
                ...inputStyle,
                minHeight: 120,
                paddingVertical: 12,
                textAlignVertical: "top",
              }}
              placeholder="Describe your feedback or issue clearly (min 10 characters)"
              placeholderTextColor={theme.colors.onSurfaceVariant}
              accessibilityLabel="Ticket description"
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={4000}
              editable={!busy}
            />

            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11.5, lineHeight: 16, ...font("bodyRegular") }}>
              File attachments can be uploaded via the web portal (mobile document picker is not
              bundled to keep Expo Go builds lightweight).
            </Text>

            <AppButton
              label={busy ? "Submitting…" : "Submit Ticket"}
              icon="send"
              loading={busy}
              disabled={busy}
              onPress={() => void handleCreate()}
            />
            <AppButton label="Cancel" variant="secondary" disabled={busy} onPress={handleBack} />
          </AppCard>
        ) : selected ? (
          <>
            <AppCard tone="pure" style={{ padding: 18, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <StatusPill
                  label={getFeedbackStatusMeta(selected.status).label}
                  tone={getFeedbackStatusMeta(selected.status).tone}
                  compact
                />
                <StatusPill label={getFeedbackPriorityLabel(selected.priority)} tone="neutral" compact />
              </View>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {selected.subject}
              </Text>
              <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyMedium") }}>
                {FEEDBACK_CATEGORY_LABELS[selected.category]} · {formatDisplayDateTime(selected.createdAtIso)}
              </Text>
              <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, lineHeight: 20, marginTop: 4, ...font("bodyRegular") }}>
                {selected.description}
              </Text>
            </AppCard>

            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                Conversation ({selected.messages.length})
              </Text>
              {selected.messages.length === 0 ? (
                <EmptyState
                  icon="forum"
                  tone="neutral"
                  title="No replies yet"
                  description="Support responses from administration will appear here."
                />
              ) : (
                selected.messages.map((msg) => (
                  <AppCard
                    key={msg.id}
                    tone={msg.senderRole === "super_admin" ? "pure" : "inset"}
                    accentColor={msg.senderRole === "super_admin" ? theme.colors.primary : undefined}
                    style={{ padding: 14, gap: 4 }}
                  >
                    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <Text style={{ color: theme.colors.onSurface, fontSize: 12.5, ...font("bodyBold") }}>
                        {msg.senderRole === "super_admin" ? "DDR Support Team" : msg.senderName ?? "You"}
                      </Text>
                      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                        {formatDisplayDateTime(msg.createdAtIso)}
                      </Text>
                    </View>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, lineHeight: 19, ...font("bodyRegular") }}>
                      {msg.body}
                    </Text>
                  </AppCard>
                ))
              )}
            </View>

            {selected.status !== "closed" ? (
              <AppCard tone="pure" style={{ padding: 16, gap: 10 }}>
                <TextInput
                  style={{ ...inputStyle, minHeight: 84, paddingVertical: 10, textAlignVertical: "top" }}
                  placeholder="Write a reply…"
                  placeholderTextColor={theme.colors.onSurfaceVariant}
                  accessibilityLabel="Ticket reply"
                  value={replyBody}
                  onChangeText={setReplyBody}
                  multiline
                  maxLength={4000}
                  editable={!busy}
                />
                <AppButton
                  label={busy ? "Sending…" : "Send Reply"}
                  icon="send"
                  loading={busy}
                  disabled={busy}
                  onPress={() => void handleReply()}
                />
              </AppCard>
            ) : (
              <StatusBanner
                tone="info"
                text="This ticket is closed. Open a new ticket if you need further assistance."
              />
            )}
          </>
        ) : null}
      </FadeInView>
    </ScreenContainer>
  );
}
