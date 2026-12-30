import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { FadeInView } from "@/components/fade-in-view";
import { confirmPrincipalAction } from "@/components/principal/confirm-dialog";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftIconWell, SoftThemeToggle } from "@/components/soft-surface";
import { StatusPill } from "@/components/student/status-pill";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useSuperAdminApi } from "@/hooks/use-super-admin-api";
import { SUPER_ADMIN_PHASE2_DEFERRED_ITEMS } from "@/lib/super-admin-portal";

export default function SuperAdminMoreScreen() {
  const { theme, soft, font } = useAppTheme();
  const { liveUser, logout } = useSuperAdminApi();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = () => {
    confirmPrincipalAction(
      "Sign Out",
      "Sign out of your Super Admin account on this device?",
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
    icon: "person-outline" | "school" | "history" | "notifications-none" | "dns" | "public",
    onPress: () => void,
  ) => (
    <AppCard
      tone="pure"
      onPress={onPress}
      accessibilityLabel={title}
      style={{ padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <SoftIconWell icon={icon} tone="purple" size={40} radius={13} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: theme.colors.onSurface, fontSize: 14, ...font("bodyBold") }}>
          {title}
        </Text>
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
          subtitle="Profile, oversight shortcuts & roadmap scope."
          trailing={<SoftThemeToggle onHero />}
        />
      }
    >
      <FadeInView style={{ gap: 16 }}>
        <AppCard tone="pure" accentColor={theme.colors.primary} style={{ padding: 14, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ color: theme.colors.onSurface, fontSize: 14.5, ...font("bodyBold") }}>
              {liveUser?.fullName ?? "Super Admin"}
            </Text>
            <StatusPill label="Phase 2 Oversight" tone="info" compact />
          </View>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12, ...font("bodyRegular") }}>
            Group-wide read-only oversight · No Accountant workstation lock required
          </Text>
        </AppCard>

        <View style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("displayBold") }}>
            Available Screens
          </Text>
          {navItem(
            "Profile & Security",
            "Live identity, session state, password recovery, and sign out.",
            "person-outline",
            () => router.push("/super-admin/profile" as never),
          )}
          {navItem(
            "Three Colleges",
            "Read-only Nursing, Paramedical & Physiotherapy overview.",
            "school",
            () => router.push("/super-admin/colleges" as never),
          )}
          {navItem(
            "Audit History",
            "Append-only events, admin actions & account status history.",
            "history",
            () => router.push("/super-admin/audit" as never),
          )}
          {navItem(
            "Alerts",
            "Account-scoped paginated in-app notification inbox.",
            "notifications-none",
            () => router.push("/super-admin/notifications" as never),
          )}
          {navItem(
            "System Posture",
            "API health, runtime adapters & deferred config gaps.",
            "dns",
            () => router.push("/super-admin/system" as never),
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
            Deferred to Later Phases / Backend Pending
          </Text>
          <AppCard tone="pure" style={{ padding: 14, gap: 10 }}>
            {SUPER_ADMIN_PHASE2_DEFERRED_ITEMS.map((item, idx) => (
              <View
                key={item.key}
                style={{
                  gap: 3,
                  paddingBottom: idx === SUPER_ADMIN_PHASE2_DEFERRED_ITEMS.length - 1 ? 0 : 10,
                  borderBottomWidth: idx === SUPER_ADMIN_PHASE2_DEFERRED_ITEMS.length - 1 ? 0 : 1,
                  borderBottomColor: soft.borderSubtle,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      color: theme.colors.onSurface,
                      fontSize: 13,
                      ...font("bodySemiBold"),
                    }}
                  >
                    {item.title}
                  </Text>
                  <StatusPill label={item.phase} tone="neutral" compact />
                </View>
                <Text
                  style={{
                    color: theme.colors.onSurfaceVariant,
                    fontSize: 11.5,
                    lineHeight: 16,
                    ...font("bodyRegular"),
                  }}
                >
                  {item.reason}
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
