import { COLLEGE_LABELS, ROLE_LABELS, type UserRole } from "@ddr/contracts";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAuth } from "@/hooks/use-auth";

const SLUG_TO_ROLE: Record<string, UserRole> = {
  "super-admin": "super_admin",
  principal: "principal",
  faculty: "faculty",
  student: "student",
  accountant: "accountant",
};

/**
 * Minimal Phase 5 protected mobile portal route shell.
 * Full role-specific dashboards open in later phases.
 */
export default function MobilePortalShellScreen() {
  const { role } = useLocalSearchParams<{ role: string }>();
  const { theme, font } = useAppTheme();
  const { user, logout } = useAuth();

  const expectedRole = SLUG_TO_ROLE[role ?? ""];

  if (!user) {
    return (
      <ScreenContainer
        gap={16}
        hero={
          <CurvedHero
            title="Sign In Required"
            subtitle="Please authenticate to access your institutional portal."
            showBack
            onBack={() => router.replace("/login-info")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
            No active session found.
          </Text>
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

  if (!expectedRole || !user.roles.includes(expectedRole)) {
    return (
      <ScreenContainer
        gap={16}
        hero={
          <CurvedHero
            title="Access Restricted"
            subtitle="Your account role cannot open this portal."
            showBack
            onBack={() => router.replace("/(public)/home")}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 14, ...font("bodyRegular") }}>
            Active role: {ROLE_LABELS[user.primaryRole]}
          </Text>
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      gap={16}
      hero={
        <CurvedHero
          title={ROLE_LABELS[expectedRole]}
          subtitle={`Welcome, ${user.fullName}`}
          showBack
          onBack={() => router.replace("/(public)/home")}
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SoftIconWell icon="verified-user" tone="teal" size={46} radius={16} filled />
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 17, ...font("displayBold") }}>
              Session Active
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12.5, ...font("bodyRegular") }}>
              Role: {ROLE_LABELS[user.primaryRole]} · Status: {user.accountStatus}
            </Text>
          </View>
        </View>
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
          Colleges:{" "}
          {user.collegeSlugs.length > 0
            ? user.collegeSlugs.map((s) => COLLEGE_LABELS[s]).join(", ")
            : "Platform-wide / Pending assignment"}
        </Text>
        <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13, ...font("bodyRegular") }}>
          Full role-specific dashboards open in later phases.
        </Text>
      </AppCard>

      <View style={{ gap: 10 }}>
        <AppButton
          label="Explore Public Campus"
          variant="secondary"
          onPress={() => router.replace("/(public)/home")}
        />
        <AppButton
          label="Sign Out"
          onPress={() => void logout().then(() => router.replace("/login-info"))}
        />
      </View>
    </ScreenContainer>
  );
}
