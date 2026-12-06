import { Platform } from "react-native";

// The button that opens the system settings app. On iOS that app is
// «Ρυθμίσεις iPhone»; Android names it plainly. Read at render, not at import.
export function openSettingsLabel(): string {
  return Platform.OS === "android" ? "Άνοιγμα Ρυθμίσεων" : "Άνοιγμα Ρυθμίσεων iPhone";
}
