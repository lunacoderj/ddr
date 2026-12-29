import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { CollegeBadge } from "@/components/college-badge";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useAccountantApi } from "@/hooks/use-accountant-api";
import {
  ACCOUNTANT_UNSUPPORTED_MODULES,
  getAccountantCollegeMeta,
} from "@/lib/accountant-portal";

export default function AccountantMoreScreen() {
  const { theme, soft, font } = useAppTheme();
  const { liveUser, assignedCollege, logout } = useAccountantApi();
  const [signingOut, setSigningOut] = useState(false);

  const colMeta = assignedCollege ? getAccountantCollegeMeta(assignedCollege) : null;

  const handleSignOut = () => {
    confirmPrincipalAction(
      "Sign Out",
      "Sign out of your Accountant account on this device?",
      "Sign Out",
      () => {
        setSigningOut(true);
        void logout().finally(() => {
          setSigningOut(false);
          router.replace("/login-info");
        });
      },
      true,
    );
  };

  const navItem = (
    title: string,
    subtitle: string,
    icon: "person-outline" | "lock-outline" | "verified-user" | "notifications-none" | "public",
    onPress: () => void,
    badge?: string,
  ) => (
    <AppCard
      tone="pure"
      onPress={onPress}
      accessibilityLabel={title}
      style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <SoftIconWell icon={icon} tone="teal" size={40} radius={13} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
            {title}
          </Text>
          {badge ? <StatusPill label={badge} tone="warning" compact /> : null}
        </View>
        <Text
          style={{
            color: theme.colors.onSurfaceVariant,
            fontSize: 12,
            lineHeight: 16,
            ...font("bodyRegular"),
          }}
        >
          {subtitle}
        </Text>
      </View>
    </AppCard>
  );

  return (
    <ScreenContainer
      hasFloatingTabBar
      gap={16}
      fixedHeader={
        <CurvedHero
          title="More"
          subtitle="Account security, status, and scope details."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        {colMeta ? (
          <AppCard tone="pure" accentColor={colMeta.accentHex} style={{ padding: 14, gap: 6 }}>
            <CollegeBadge slug={colMeta.slug} />
            <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
              {liveUser?.fullName ?? "Accountant"}
            </Text>
            <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
              {colMeta.fullName} · Assigned college only
            </Text>
          </AppCard>
        ) : null}

        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Available Screens
          </Text>
          {navItem(
            "Profile & Security",
            "Identity, session check, password change, and sign out.",
            "person-outline",
            () => router.push("/accountant/profile" as never),
          )}
          {navItem(
            "Device Security",
            "Backend-confirmed workstation verification status.",
            "verified-user",
            () => router.push("/accountant/security" as never),
          )}
          {navItem(
            "Fee Rules (Restricted)",
            "Paused pending backend workstationVerified enforcement.",
            "lock-outline",
            () => router.push("/accountant/fee-rules" as never),
            "Restricted",
          )}
          {navItem(
            "Notifications",
            "Account-scoped paginated in-app alerts.",
            "notifications-none",
            () => router.push("/accountant/notifications" as never),
          )}
          {navItem(
            "Public Campus",
            "Return to public DDR Group of Institutions pages.",
            "public",
            () => router.replace("/(public)/home"),
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Unavailable / Out of Scope
          </Text>
          <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
            {ACCOUNTANT_UNSUPPORTED_MODULES.map((mod, idx) => (
              <View
                key={mod.key}
                style={{
                  gap: 3,
                  paddingBottom: idx === ACCOUNTANT_UNSUPPORTED_MODULES.length - 1 ? 0 : 10,
                  borderBottomWidth: idx === ACCOUNTANT_UNSUPPORTED_MODULES.length - 1 ? 0 : 1,
                  borderBottomColor: soft.borderSubtle,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <Text
                    style={{
                      flex: 1,
                      color: theme.colors.onSurface,
                      fontSize: 13,
                      ...font("bodySemiBold"),
                    }}
                  >
                    {mod.title}
                  </Text>
                  <StatusPill label="Unavailable" tone="neutral" compact />
                </View>
                <Text
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    fontSize: 11.5,
                    lineHeight: 16,
                    ...font("bodyRegular"),
                  }}
                >
                  {mod.reason}
                </Text>
              </View>
            ))}
          </AppCard>
        </View>

        <AppButton
          label={signingOut ? "Signing Out…" : "Sign Out"}
          variant="destructive"
          icon="logout"
          loading={signingOut}
          disabled={signingOut}
          onPress={handleSignOut}
        />
      </FadeInView>
    </ScreenContainer>
  );
}
