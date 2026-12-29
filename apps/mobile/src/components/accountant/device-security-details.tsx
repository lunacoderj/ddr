import { Platform, Text, View } from "react-native";
import { AppCard } from "@/components/app-card";
import { StatusBanner } from "@/components/status-states";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { formatDisplayDateTime } from "@/lib/student-portal";

export function DeviceSecurityDetails({
  isLiveVerified,
  workstationVerified,
  workstationId,
  verifiedAtIso,
  collegeLabel,
}: {
  isLiveVerified: boolean;
  workstationVerified: boolean;
  workstationId: string | null;
  verifiedAtIso: string | null;
  collegeLabel: string | null;
}) {
  const { theme, soft, font } = useAppTheme();

  const statusMeta = !isLiveVerified
    ? { label: "Unavailable (Offline)", tone: "warning" as const }
    : workstationVerified
      ? { label: "Backend Verified", tone: "success" as const }
      : { label: "Not Verified", tone: "error" as const };

  const row = (label: string, value: string) => (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: soft.borderSubtle,
      }}
    >
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
        {label}
      </Text>
      <Text
        selectable
        style={{
          color: theme.colors.onSurface,
          fontSize: 13,
          textAlign: "right",
          flexShrink: 1,
          ...font("bodyBold"),
        }}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ gap: 12 }}>
      <AppCard tone="pure" style={{ padding: 18, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15.5, ...font("displayBold") }}>
            Workstation Verification
          </Text>
          <StatusPill label={statusMeta.label} tone={statusMeta.tone} compact />
        </View>

        <View>
          {row(
            "Verification Source",
            isLiveVerified ? "Live GET /api/v1/auth/me" : "Unavailable (backend unreachable)",
          )}
          {row(
            "Workstation Status",
            !isLiveVerified
              ? "Unavailable"
              : workstationVerified
                ? "Verified by backend"
                : "Not verified / restricted",
          )}
          {row("Workstation ID", isLiveVerified && workstationId ? workstationId : "Not reported")}
          {row("Assigned College", collegeLabel ?? "Not assigned")}
          {row(
            "Last Server Check",
            verifiedAtIso ? formatDisplayDateTime(verifiedAtIso) : "Not confirmed in this session",
          )}
          {row(
            "Session Storage",
            Platform.OS === "web"
              ? "In-memory only (Web preview)"
              : "Encrypted Keystore (expo-secure-store)",
          )}
          {row("Hardware ECDSA P-256", "Not implemented on mobile (Phase 2)")}
        </View>
      </AppCard>

      <StatusBanner
        tone="info"
        icon="security"
        text="Workstation label, registration timestamp, and attestation history are not yet exposed by a dedicated accountant API endpoint. Native Android Keystore ECDSA P-256 signing is planned for a future development build — no simulated signing, MAC address, or IP-based identity is used."
      />
    </View>
  );
}
