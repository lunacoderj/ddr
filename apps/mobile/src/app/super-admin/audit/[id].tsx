import { AUDIT_MODULE_LABELS, ROLE_LABELS, type AuditEventDetail } from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { LoadingSkeleton, StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { extractSuperAdminError, useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { getAuditOutcomeMeta, redactSensitiveValue } from "@/lib/super-admin-portal";
import { formatDisplayDateTime } from "@/lib/student-portal";

function safeJsonPreview(value: unknown): string {
  try {
    return JSON.stringify(redactSensitiveValue(value), null, 2);
  } catch {
    return "[Unserializable snapshot]";
  }
}

export default function SuperAdminAuditDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { theme, soft, font } = useAppTheme();
  const { runSuperAdminRequest, reverifyNow } = useSuperAdminApi();

  const seqRef = useRef(0);
  const [detail, setDetail] = useState<AuditEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/super-admin/audit" as never);
  };

  const loadEvent = useCallback(async () => {
    if (!id) {
      setError("Missing audit event ID.");
      setLoading(false);
      return;
    }
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await runSuperAdminRequest((c) => c.adminGetAuditEventDetail(id));
      if (seq !== seqRef.current) return;
      setDetail(res.data);
    } catch (err) {
      if (seq !== seqRef.current) return;
      const info = extractSuperAdminError(err, "Unable to load audit event details.");
      setError(info.message);
      if (info.isAuthError || info.isForbidden) void reverifyNow();
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [id, reverifyNow, runSuperAdminRequest]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const detailRow = (label: string, value: string | null | undefined) => {
    if (!value) return null;
    return (
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: 12,
          paddingVertical: 7,
          borderBottomWidth: 1,
          borderBottomColor: soft.borderSubtle,
        }}
      >
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
          {label}
        </Text>
        <Text
          selectable
          style={{
            color: theme.colors.onSurface,
            fontSize: 12.5,
            textAlign: "right",
            flexShrink: 1,
            ...font("bodySemiBold"),
          }}
        >
          {value}
        </Text>
      </View>
    );
  };

  const outcome = detail ? getAuditOutcomeMeta(detail.outcome) : null;

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Audit Event"
          subtitle="Immutable event record (read-only)."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 14 }}>
        <StatusBanner
          tone="info"
          icon="shield"
          text="Sensitive keys are redacted both server-side and client-side before display. Audit events cannot be modified or deleted."
        />

        {error ? (
          <View style={{ gap: 8 }}>
            <StatusBanner tone="warning" icon="sync-problem" text={error} />
            <AppButton
              label="Retry"
              variant="secondary"
              icon="refresh"
              onPress={() => void loadEvent()}
            />
          </View>
        ) : null}

        {loading ? (
          <LoadingSkeleton count={4} />
        ) : !detail ? (
          <EmptyState
            icon="history"
            tone="purple"
            title="Event unavailable"
            description="This audit event could not be retrieved."
          />
        ) : (
          <>
            <AppCard tone="pure" style={{ padding: 16, gap: 10 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <StatusPill
                  label={AUDIT_MODULE_LABELS[detail.module] ?? detail.module}
                  tone="info"
                  compact
                />
                {outcome ? <StatusPill label={outcome.label} tone={outcome.tone} compact /> : null}
              </View>
              <Text style={{ color: theme.colors.onSurface, fontSize: 16, ...font("displayBold") }}>
                {detail.action}
              </Text>
              <View>
                {detailRow("Event ID", detail.id)}
                {detailRow("Request ID", detail.requestId)}
                {detailRow("Timestamp", formatDisplayDateTime(detail.createdAtIso))}
                {detailRow("Entity", `${detail.entityType}${detail.entityId ? ` (${detail.entityId})` : ""}`)}
                {detailRow("Actor Name", detail.actorName)}
                {detailRow(
                  "Actor Role",
                  detail.actorRole ? ROLE_LABELS[detail.actorRole] : null,
                )}
                {detailRow("College", detail.collegeName ?? detail.collegeSlug)}
                {detailRow("IP Address", detail.ipAddress)}
                {detailRow("User Agent", detail.userAgent)}
              </View>
            </AppCard>

            {detail.previousState ? (
              <AppCard tone="pure" style={{ padding: 14, gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                  Previous State (Redacted)
                </Text>
                <View
                  style={{
                    backgroundColor: soft.surfaceInset,
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <Text
                    selectable
                    style={{
                      color: theme.colors.onSurface,
                      fontSize: 11.5,
                      fontFamily: "monospace",
                    }}
                  >
                    {safeJsonPreview(detail.previousState)}
                  </Text>
                </View>
              </AppCard>
            ) : null}

            {detail.newState ? (
              <AppCard tone="pure" style={{ padding: 14, gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
                  New State (Redacted)
                </Text>
                <View
                  style={{
                    backgroundColor: soft.surfaceInset,
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <Text
                    selectable
                    style={{
                      color: theme.colors.onSurface,
                      fontSize: 11.5,
                      fontFamily: "monospace",
                    }}
                  >
                    {safeJsonPreview(detail.newState)}
                  </Text>
                </View>
              </AppCard>
            ) : null}

            {detail.relatedAdminActions.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
                  Related Admin Actions ({detail.relatedAdminActions.length})
                </Text>
                {detail.relatedAdminActions.map((ra) => (
                  <AppCard key={ra.id} tone="pure" style={{ padding: 14, gap: 4 }}>
                    <Text style={{ color: theme.colors.onSurface, fontSize: 13.5, ...font("bodyBold") }}>
                      {ra.actionType}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
                      {ra.reason}
                    </Text>
                    <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 11, ...font("bodyRegular") }}>
                      {ra.actorName ? `By ${ra.actorName}` : "System"}
                      {ra.targetName ? ` → ${ra.targetName}` : ""} ·{" "}
                      {formatDisplayDateTime(ra.performedAtIso)}
                    </Text>
                  </AppCard>
                ))}
              </View>
            ) : null}
          </>
        )}
      </FadeInView>
    </ScreenContainer>
  );
}
