import { ApiClientError, createApiClient } from "@ddr/api-client";
import { ROLE_LABELS, type AuthSessionUser } from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { SuperAdminLiveVerificationContext } from "@/hooks/use-super-admin-api";
import { useAuth } from "@/hooks/use-auth";
import { evaluateSuperAdminAccess } from "@/lib/super-admin-portal";
import { mobileConfig } from "@/lib/config";

/**
 * Authoritative frontend gate for all Super Admin Portal routes.
 *
 * Security invariants:
 * - Always runs live `GET /api/v1/auth/me` verification on entry/userId change/manual check.
 * - Fails closed when offline, unreachable, expired, inactive, or non-`super_admin`.
 * - Clears live state synchronously on `userId` change so cross-account flashes cannot occur.
 * - Super Admin does NOT require Accountant workstation verification.
 * - Backend `requireRoles("super_admin")` remains the authoritative boundary.
 */
export function SuperAdminPortalGuard({ children }: { children: ReactNode }) {
  const { theme, font } = useAppTheme();
  const {
    user,
    sessionStatus,
    sessionError,
    isRestoring,
    executeWithAuthRetry,
    logout,
  } = useAuth();

  const [liveUser, setLiveUser] = useState<AuthSessionUser | null>(null);
  const [isLiveVerified, setIsLiveVerified] = useState(false);
  const [verifiedAtIso, setVerifiedAtIso] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(true);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const seqRef = useRef(0);
  const userId = user?.userId ?? null;
  const userRef = useRef(user);
  userRef.current = user;

  const reverifyNow = useCallback(async () => {
    const seq = ++seqRef.current;
    const baseUrl = mobileConfig.apiBaseUrl;
    const expectedUserId = userRef.current?.userId ?? null;
    if (!expectedUserId || !baseUrl) {
      if (seq === seqRef.current) {
        setLiveUser(null);
        setIsLiveVerified(false);
        setVerifiedAtIso(null);
        setVerificationError(
          !baseUrl
            ? "Backend API is not configured (set EXPO_PUBLIC_API_BASE_URL)."
            : null,
        );
        setVerifying(false);
      }
      return;
    }

    setVerifying(true);
    setVerificationError(null);
    try {
      const fresh = await executeWithAuthRetry(async (accessToken) => {
        const client = createApiClient({
          baseUrl,
          timeoutMs: mobileConfig.apiTimeoutMs,
          getAuthToken: () => accessToken,
        });
        const res = await client.authMe();
        return res.data;
      });
      if (seq !== seqRef.current || userRef.current?.userId !== expectedUserId) return;
      setLiveUser(fresh);
      setIsLiveVerified(true);
      setVerifiedAtIso(new Date().toISOString());
    } catch (err) {
      if (seq !== seqRef.current) return;
      // Fail closed: clear live verification whenever backend confirmation fails.
      setLiveUser(null);
      setIsLiveVerified(false);
      setVerifiedAtIso(null);
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
        setVerificationError(err.message || "Session is no longer authorized.");
      } else {
        setVerificationError(
          "Unable to confirm your Super Admin session with the server. Cached role flags cannot unlock administrative controls.",
        );
      }
    } finally {
      if (seq === seqRef.current) {
        setVerifying(false);
      }
    }
  }, [executeWithAuthRetry]);

  useEffect(() => {
    if (!isRestoring && sessionStatus === "expired") {
      router.replace("/login-info");
    }
  }, [isRestoring, sessionStatus]);

  useEffect(() => {
    if (isRestoring) return;
    // Synchronously clear any prior account's live verification state on userId change.
    setLiveUser(null);
    setIsLiveVerified(false);
    setVerifiedAtIso(null);
    if (!userId) {
      setVerificationError(null);
      setVerifying(false);
      return;
    }
    void reverifyNow();
  }, [isRestoring, userId, reverifyNow]);

  const matchesActiveUser = Boolean(userId && liveUser && liveUser.userId === userId);
  const decision = useMemo(
    () => evaluateSuperAdminAccess(matchesActiveUser ? liveUser : null, isLiveVerified && matchesActiveUser),
    [isLiveVerified, liveUser, matchesActiveUser],
  );

  const contextValue = useMemo(
    () => ({
      liveUser: matchesActiveUser ? liveUser : null,
      isLiveVerified: isLiveVerified && matchesActiveUser,
      verifiedAtIso,
      verifying,
      verificationError,
      decision,
      reverifyNow,
    }),
    [
      decision,
      isLiveVerified,
      liveUser,
      matchesActiveUser,
      reverifyNow,
      verificationError,
      verifiedAtIso,
      verifying,
    ],
  );

  const handleSignOut = () => {
    setSigningOut(true);
    void logout().finally(() => {
      setSigningOut(false);
      router.replace("/login-info");
    });
  };

  if (isRestoring || (userId && verifying && !matchesActiveUser)) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Super Admin Portal"
            subtitle="Verifying live institutional authorization…"
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 24, alignItems: "center", gap: 12 }}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyMedium") }}>
            Confirming Super Admin identity with backend…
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
            subtitle="Authenticate with an active Super Admin account."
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
              Please sign in with an active Super Admin account.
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

  if (decision.state === "unverified_session" || decision.state === "unauthenticated") {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Verification Unavailable"
            subtitle="Live backend confirmation required."
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <StatusBanner
          tone="warning"
          icon="wifi-off"
          text={verificationError ?? decision.reason}
        />
        <View style={{ gap: 10 }}>
          <AppButton
            label={verifying ? "Checking…" : "Retry Live Verification"}
            icon="refresh"
            loading={verifying}
            disabled={verifying || signingOut}
            onPress={() => void reverifyNow()}
          />
          <AppButton
            label="Explore as Public"
            variant="secondary"
            disabled={signingOut}
            onPress={() => router.replace("/(public)/home")}
          />
          <AppButton
            label={signingOut ? "Signing Out…" : "Sign Out"}
            variant="destructive"
            icon="logout"
            loading={signingOut}
            disabled={signingOut}
            onPress={handleSignOut}
          />
        </View>
      </ScreenContainer>
    );
  }

  if (decision.state === "forbidden_role" || decision.state === "inactive_account") {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Access Restricted"
            subtitle="Super Admin authorization required."
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 20, gap: 12 }}>
          <Text style={{ color: theme.colors.onSurface, fontSize: 15, ...font("bodyBold") }}>
            {liveUser ? `Signed in as ${ROLE_LABELS[liveUser.primaryRole]}` : "Unauthorized Account"}
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, lineHeight: 20, ...font("bodyRegular") }}>
            {decision.reason}
          </Text>
          {liveUser && !liveUser.roles.includes("super_admin") ? (
            <AppButton
              label={`Open ${ROLE_LABELS[liveUser.primaryRole]} Portal`}
              onPress={() => router.replace(liveUser.portalPath as never)}
            />
          ) : null}
          <AppButton
            label="Explore as Public"
            variant="secondary"
            onPress={() => router.replace("/(public)/home")}
          />
          <AppButton
            label={signingOut ? "Signing Out…" : "Sign Out"}
            variant="destructive"
            loading={signingOut}
            disabled={signingOut}
            onPress={handleSignOut}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  return (
    <SuperAdminLiveVerificationContext.Provider value={contextValue}>
      {children}
    </SuperAdminLiveVerificationContext.Provider>
  );
}
