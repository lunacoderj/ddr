import { router } from "expo-router";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { EmptyState } from "@/components/empty-state";
import { FadeInView } from "@/components/fade-in-view";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { ACCOUNTANT_FEE_RULES_RESTRICTION } from "@/lib/accountant-portal";

/**
 * Intentionally restricted screen — NEVER calls `/api/v1/admin/fees/*`.
 * Phase 1 audit found those read endpoints do not check `user.workstationVerified`
 * for accountants; exposure remains blocked until approved backend remediation.
 */
export default function AccountantFeeRulesRestrictedScreen() {
  const { theme, font } = useAppTheme();

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/accountant/more" as never);
  };

  return (
    <ScreenContainer
      gap={16}
      fixedHeader={
        <CurvedHero
          title="Fee Rules"
          subtitle="Restricted pending backend authorization fix."
          showBack
          onBack={handleBack}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <StatusBanner
          tone="warning"
          icon="lock-outline"
          text="Restricted by security policy. This screen makes zero requests to /api/v1/admin/fees/*."
        />

        <EmptyState
          icon="lock-outline"
          tone="gold"
          title="Fee Configuration Temporarily Restricted"
          description={ACCOUNTANT_FEE_RULES_RESTRICTION}
        />

        <AppCard tone="pure" style={{ padding: 16, gap: 6 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
            Required Before Enabling
          </Text>
          <Text
            style={{
              color: theme.colors.onSurfaceVariant,
              fontSize: 12.5,
              lineHeight: 18,
              ...font("bodyRegular"),
            }}
          >
            An independently approved backend change must enforce `workstationVerified === true`
            on accountant read routes under `/api/v1/admin/fees/*`, matching the enforcement on
            `GET /api/v1/fees/college/:collegeSlug/overview`.
          </Text>
        </AppCard>

        <View style={{ gap: 10 }}>
          <AppButton
            label="Back to More"
            variant="secondary"
            onPress={handleBack}
          />
        </View>
      </FadeInView>
    </ScreenContainer>
  );
}
