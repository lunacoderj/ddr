import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { publicApi } from "@/lib/public-api";

export interface NetworkStatus {
  isOffline: boolean;
  checking: boolean;
  recheck: () => Promise<void>;
}

interface WebGlobalShape {
  navigator?: { onLine?: boolean };
  addEventListener?: (event: string, listener: () => void) => void;
  removeEventListener?: (event: string, listener: () => void) => void;
}

function getWebGlobals(): WebGlobalShape | null {
  if (Platform.OS !== "web") return null;
  return globalThis as unknown as WebGlobalShape;
}

/**
 * Lightweight, Expo-Go-compatible connectivity helper (avoids native-only dependencies).
 * - On web preview, listens to browser online/offline events.
 * - On Android/iOS, checks backend `/health` when `EXPO_PUBLIC_API_BASE_URL` is configured.
 */
export function useNetworkStatus(): NetworkStatus {
  const [isOffline, setIsOffline] = useState(false);
  const [checking, setChecking] = useState(false);

  const recheck = useCallback(async () => {
    setChecking(true);
    try {
      const web = getWebGlobals();
      if (web?.navigator?.onLine === false) {
        setIsOffline(true);
        return;
      }
      const health = await publicApi.checkBackendHealth();
      setIsOffline(health.checkedBackend ? !health.reachable : false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const web = getWebGlobals();
    if (web?.addEventListener && web.removeEventListener) {
      const update = () => setIsOffline(web.navigator?.onLine === false);
      update();
      web.addEventListener("online", update);
      web.addEventListener("offline", update);
      return () => {
        web.removeEventListener?.("online", update);
        web.removeEventListener?.("offline", update);
      };
    }

    if (publicApi.isBackendConfigured) {
      void recheck();
    }
  }, [recheck]);

  return { isOffline, checking, recheck };
}
