import { ROLE_LABELS } from "@ddr/contracts";
import { router } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";
import { canAccessStudentPortal } from "@/lib/student-portal";

/**
 * Frontend guard for all Student Portal routes.
 * Note: Backend authorization and PostgreSQL RLS remain the authoritative security boundary.
 */
export function StudentPortalGuard({ children }: { children: ReactNode }) {
  const { theme, font } = useAppTheme();
  const { user, sessionStatus, sessionError, isRestoring } = useAuth();

  useEffect(() => {
    if (!isRestoring && sessionStatus === "expired") {
      router.replace("/login-info");
    }
  }, [isRestoring, sessionStatus]);

  if (isRestoring) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Student Portal"
            subtitle="Restoring your secure student session…"
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 24, alignItems: "center", gap: 12 }}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyMedium") }}>
            Verifying encrypted credentials…
          </Text>
        </AppCard>
      </ScreenContainer>
    );
  }

  if (!user) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Sign In Required"
            subtitle="Authenticate with your student account to continue."
            showBack
            onBack={() => router.replace("/login-info")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          {sessionError ? (
            <StatusBanner tone="warning" icon="history" text={sessionError} />
          ) : (
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
              Please sign in with an active provisioned student account to open the Student Portal.
            </Text>
          )}
          <AppButton label="Login to Your Account" onPress={() => router.replace("/login-info")} />
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  if (!canAccessStudentPortal(user)) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Access Restricted"
            subtitle="Only active student accounts can open the Student Portal."
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("bodyBold") }}>
              Signed in as {ROLE_LABELS[user.primaryRole]}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyRegular") }}>
              Account status: {user.accountStatus}. Switch to your authorized portal or return to
              public campus browsing.
            </Text>
          </View>
          {user.primaryRole !== "student" ? (
            <AppButton
              label={`Open ${ROLE_LABELS[user.primaryRole]} Portal`}
              onPress={() => router.replace(user.portalPath as never)}
            />
          ) : null}
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  return <>{children}</>;
}
