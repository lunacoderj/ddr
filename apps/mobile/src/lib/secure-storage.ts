import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Minimal encrypted storage interface shared by `auth-session.ts` and tests.
 */
export interface SecureSessionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

const memoryFallback = new Map<string, string>();

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/**
 * Platform-aware secure session storage:
 * - Android/iOS: `expo-secure-store` (encrypted Android Keystore / iOS Keychain,
 *   device-only — never backed up to cloud or stored in plaintext AsyncStorage).
 * - Web preview: strictly in-memory Map fallback (zero localStorage secret persistence).
 */
export function createPlatformSecureStorage(): SecureSessionStorage {
  if (Platform.OS === "web") {
    return {
      async getItem(key) {
        return memoryFallback.get(key) ?? null;
      },
      async setItem(key, value) {
        memoryFallback.set(key, value);
      },
      async deleteItem(key) {
        memoryFallback.delete(key);
      },
    };
  }

  return {
    async getItem(key) {
      try {
        return await SecureStore.getItemAsync(key, SECURE_OPTIONS);
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      await SecureStore.setItemAsync(key, value, SECURE_OPTIONS);
    },
    async deleteItem(key) {
      try {
        await SecureStore.deleteItemAsync(key, SECURE_OPTIONS);
      } catch {
        // Ignore deletion errors for missing keys during logout/cleanup.
      }
    },
  };
}
