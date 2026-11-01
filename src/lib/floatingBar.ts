import { useSafeAreaInsets } from "react-native-safe-area-context";
import { floatingBar } from "../config/theme";

// DESIGN_SPEC.md section 5: FloatingTabBar vertical position, Scroll clearance.
export function floatingBarLayout(insetsBottom: number) {
  const barBottom = Math.max(insetsBottom, floatingBar.minBottom);
  return {
    barBottom,
    scrollClearance: barBottom + floatingBar.barHeight + floatingBar.clearanceGap,
    chatDock: barBottom + floatingBar.barHeight + floatingBar.chatDockGap,
    undoBottom: barBottom + floatingBar.barHeight + floatingBar.undoGap,
  };
}

export function useFloatingBarLayout() {
  return floatingBarLayout(useSafeAreaInsets().bottom);
}
