import { router } from "expo-router";
import { View } from "react-native";
import { DeviceSecurityDetails } from "@/components/accountant/device-security-details";
import { AppButton } from "@/components/app-button";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { useAccountantApi } from "@/hooks/use-accountant-api";
import { getAccountantCollegeMeta } from "@/lib/accountant-portal";

export default function AccountantDeviceSecurityScreen() {
  const {
    liveUser,
    isLiveVerified,
    verifiedAtIso,
    verifying,
    assignedCollege,
    reverifyNow,
  } = useAccountantApi();

  const colMeta = assignedCollege ? getAccountantCollegeMeta(assignedCollege) : null;

  return (
    <ScreenContainer
      hasFloatingTabBar
      refreshing={verifying}
      onRefresh={() => void reverifyNow()}
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Device Security"
          subtitle="Backend-confirmed workstation verification status."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <DeviceSecurityDetails
          isLiveVerified={isLiveVerified}
          workstationVerified={
            isLiveVerified &&
            liveUser?.workstationVerified === true &&
            liveUser?.accountant?.workstationVerified === true
          }
          workstationId={liveUser?.accountant?.workstationId ?? null}
          verifiedAtIso={verifiedAtIso}
          collegeLabel={colMeta ? colMeta.fullName : null}
        />

        <View style={{ gap: 10 }}>
          <AppButton
            label={verifying ? "Verifying…" : "Re-Verify With Server"}
            icon="refresh"
            loading={verifying}
            disabled={verifying}
            onPress={() => void reverifyNow()}
          />
          <AppButton
            label="Profile & Password"
            variant="secondary"
            icon="person-outline"
            onPress={() => router.push("/accountant/profile" as never)}
          />
        </View>
      </FadeInView>
    </ScreenContainer>
  );
}
