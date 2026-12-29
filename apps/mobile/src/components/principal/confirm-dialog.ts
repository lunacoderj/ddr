import { Alert, Platform } from "react-native";

export function confirmPrincipalAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
  destructive = false,
) {
  if (Platform.OS === "web") {
    const maybeConfirm = (globalThis as { confirm?: (msg?: string) => boolean }).confirm;
    const ok = typeof maybeConfirm === "function" ? maybeConfirm(`${title}\n\n${message}`) : true;
    if (ok) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: onConfirm },
  ]);
}
