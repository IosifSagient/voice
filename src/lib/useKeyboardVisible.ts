import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// Kept under lib/ for the same reason as useReducedMotionPreference. Android
// has no keyboardWill* events.
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const isIos = Platform.OS === "ios";
    const subscriptions = [
      Keyboard.addListener(isIos ? "keyboardWillShow" : "keyboardDidShow", () => setVisible(true)),
      Keyboard.addListener(isIos ? "keyboardWillHide" : "keyboardDidHide", () => setVisible(false)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return visible;
}
