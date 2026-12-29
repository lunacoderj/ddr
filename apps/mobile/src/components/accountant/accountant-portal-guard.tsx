import { ApiClientError, createApiClient } from "@ddr/api-client";
import { ROLE_LABELS, type AuthSessionUser } from "@ddr/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { ChangePasswordCard } from "@/components/accountant/change-password-card";
import { DeviceSecurityDetails } from "@/components/accountant/device-security-details";
import { AppButton } from "@/components/app-button";
import { AppCard } from "@/components/app-card";
import { ScreenContainer } from "@/components/screen-container";
import { CurvedHero, SoftThemeToggle } from "@/components/soft-surface";
import { StatusBanner } from "@/components/status-states";
import { useAppTheme } from "@/hooks/use-app-theme";
import { AccountantLiveVerificationContext } from "@/hooks/use-accountant-api";
import { useAuth } from "@/hooks/use-auth";
import {
  evaluateAccountantAccess,
  getAccountantCollegeMeta,
} from "@/lib/accountant-portal";
import { mobileConfig } from "@/lib/config";

/**
 * Authoritative frontend gate for all Accountant Portal routes.
 *
 * CRITICAL SECURITY REQUIREMENT:
 * - Always performs a LIVE `GET /api/v1/auth/me` verification when entering or refreshing.
 * - NEVER trusts a locally cached SecureStore `workstationVerified` flag as proof.
 * - If offline / unreachable / revoked / unverified, blocks financial screens immediately.
 * - Backend RBAC (`requireRoles` + `canAccessCollege` + `workstationVerified`) remains authoritative.
 */
export function AccountantPortalGuard({ children }: { children: ReactNode }) {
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
    if (!userRef.current || !baseUrl) {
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
      if (seq !== seqRef.current) return;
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
          "Unable to confirm your accountant session and workstation status with the server. Cached device status cannot unlock financial records.",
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
    if (!userId) {
      setLiveUser(null);
      setIsLiveVerified(false);
      setVerifiedAtIso(null);
      setVerifying(false);
      return;
    }
    void reverifyNow();
  }, [isRestoring, userId, reverifyNow]);

  const decision = useMemo(
    () => evaluateAccountantAccess(liveUser, isLiveVerified),
    [liveUser, isLiveVerified],
  );

  const contextValue = useMemo(
    () => ({
      liveUser,
      isLiveVerified,
      verifiedAtIso,
      verifying,
      verificationError,
      decision,
      assignedCollege: decision.collegeSlug,
      reverifyNow,
    }),
    [
      decision,
      isLiveVerified,
      liveUser,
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

  if (isRestoring || (user && verifying && !isLiveVerified)) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Accountant Portal"
            subtitle="Confirming session & workstation status with the server…"
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <AppCard tone="pure" style={{ padding: 24, alignItems: "center", gap: 12 }}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13.5, ...font("bodyMedium") }}>
            Performing live backend verification…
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
            subtitle="Authenticate with your Accountant account to continue."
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
              Please sign in with an active provisioned Accountant account.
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

  if (decision.state === "unverified_session") {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Verification Unavailable"
            subtitle="Backend workstation check required."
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
        <DeviceSecurityDetails
          isLiveVerified={false}
          workstationVerified={false}
          workstationId={null}
          verifiedAtIso={null}
          collegeLabel={null}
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

  if (
    decision.state === "forbidden_role" ||
    decision.state === "inactive_account" ||
    decision.state === "no_college"
  ) {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Access Restricted"
            subtitle="Accountant Portal authorization denied."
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
          {liveUser && !liveUser.roles.includes("accountant") ? (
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

  if (decision.state === "must_change_password") {
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Password Change Required"
            subtitle="Update your temporary password to continue."
            showBack
            onBack={handleSignOut}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <StatusBanner
          tone="warning"
          icon="lock-outline"
          text="The server requires changing your temporary password before accessing institutional resources."
        />
        <ChangePasswordCard
          forced
          title="Set Your Permanent Password"
          subtitle="After updating your password, active sessions are revoked and you will sign in again."
          onSubmitChange={async (input) => {
            const baseUrl = mobileConfig.apiBaseUrl;
            if (!baseUrl) {
              throw new Error("Backend API is not configured.");
            }
            const res = await executeWithAuthRetry(async (accessToken) => {
              const client = createApiClient({
                baseUrl,
                timeoutMs: mobileConfig.apiTimeoutMs,
                getAuthToken: () => accessToken,
              });
              return client.authV2AccountantChangePassword(input);
            });
            return res.data;
          }}
          onSignOutAfterSuccess={async () => {
            await logout();
            router.replace("/login-info");
          }}
        />
        <AppButton
          label={signingOut ? "Signing Out…" : "Sign Out"}
          variant="secondary"
          disabled={signingOut}
          onPress={handleSignOut}
        />
      </ScreenContainer>
    );
  }

  if (decision.state === "workstation_unverified") {
    const colMeta = decision.collegeSlug
      ? getAccountantCollegeMeta(decision.collegeSlug)
      : null;
    return (
      <ScreenContainer
        gap={16}
        fixedHeader={
          <CurvedHero
            title="Workstation Verification Required"
            subtitle={colMeta ? colMeta.fullName : "Institutional workstation required"}
            showBack
            onBack={() => router.replace("/(public)/home")}
            trailing={<SoftThemeToggle onHero />}
          />
        }
      >
        <StatusBanner
          tone="warning"
          icon="lock-outline"
          text="Financial records are locked because the backend has NOT confirmed an approved institutional workstation for this session. Local flags never bypass this check."
        />
        <DeviceSecurityDetails
          isLiveVerified={isLiveVerified}
          workstationVerified={false}
          workstationId={liveUser?.accountant?.workstationId ?? null}
          verifiedAtIso={verifiedAtIso}
          collegeLabel={colMeta ? colMeta.fullName : null}
        />
        <ChangePasswordCard
          title="Change Password"
          subtitle="Accountant accounts have no email configured; password resets outside this flow require Super Admin."
          onSubmitChange={async (input) => {
            const baseUrl = mobileConfig.apiBaseUrl;
            if (!baseUrl) {
              throw new Error("Backend API is not configured.");
            }
            const res = await executeWithAuthRetry(async (accessToken) => {
              const client = createApiClient({
                baseUrl,
                timeoutMs: mobileConfig.apiTimeoutMs,
                getAuthToken: () => accessToken,
              });
              return client.authV2AccountantChangePassword(input);
            });
            return res.data;
          }}
          onSignOutAfterSuccess={async () => {
            await logout();
            router.replace("/login-info");
          }}
        />
        <View style={{ gap: 10 }}>
          <AppButton
            label={verifying ? "Checking…" : "Re-Verify Workstation Status"}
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

  return (
    <AccountantLiveVerificationContext.Provider value={contextValue}>
      {children}
    </AccountantLiveVerificationContext.Provider>
  );
}
