import { Alert } from "react-native";

// The one delete confirmation for a task row (DESIGN_SPEC.md section 5, TaskRow,
// Press): TaskRow's long press and accessibility action, and a starred row on
// Home that is lifted and released in place.
export function confirmTaskDelete(onConfirm: () => void) {
  Alert.alert("Διαγραφή εργασίας;", undefined, [
    { text: "Άκυρο", style: "cancel" },
    { text: "Διαγραφή", style: "destructive", onPress: onConfirm },
  ]);
}
