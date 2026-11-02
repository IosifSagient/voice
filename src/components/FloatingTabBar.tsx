import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PressableScale } from "./PressableScale";
import { colors, floatingBar, radii, shadows, type } from "../config/theme";

export type FloatingTab = {
  key: string;
  label: string;
  icon: ComponentProps<typeof Ionicons>["name"];
};

type Props = {
  tabs: FloatingTab[];
  activeKey: string;
  onSelect: (key: string) => void;
  onLongPress: (key: string) => void;
  bottom: number;
};

const CHROME_MAX_FONT_SCALE = 1.3;

// DESIGN_SPEC.md section 5. The active pill is a plain conditional style, so it
// swaps instantly (ANIMATION_SPEC.md GLOBAL > Tab Bar).
export function FloatingTabBar({ tabs, activeKey, onSelect, onLongPress, bottom }: Props) {
  return (
    <View accessibilityRole="tablist" style={[styles.pill, { bottom }]}>
      {tabs.map((tab) => {
        const selected = tab.key === activeKey;
        return (
          <PressableScale
            key={tab.key}
            testID={`floating-tab-${tab.key}`}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => onSelect(tab.key)}
            onLongPress={() => onLongPress(tab.key)}
            style={styles.tab}
            contentStyle={[styles.tabContent, selected && styles.tabContentActive]}
          >
            <Ionicons
              name={tab.icon}
              size={floatingBar.tabIconSize}
              color={selected ? colors.accent : colors.textMuted}
            />
            <Text
              style={selected ? styles.labelActive : styles.label}
              maxFontSizeMultiplier={CHROME_MAX_FONT_SCALE}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: "absolute",
    left: floatingBar.sideMargin,
    right: floatingBar.sideMargin + floatingBar.captureSize + floatingBar.captureGap,
    height: floatingBar.barHeight,
    borderRadius: radii.tabPill,
    backgroundColor: colors.bgCard,
    flexDirection: "row",
    ...shadows.floating,
  },
  tab: {
    flex: 1,
    height: floatingBar.barHeight,
    padding: floatingBar.activePillInset,
  },
  tabContent: {
    height: floatingBar.activePillHeight,
    borderRadius: radii.activeTab,
    alignItems: "center",
    justifyContent: "center",
  },
  tabContentActive: {
    backgroundColor: colors.fill,
  },
  label: {
    ...type.tabLabel,
    color: colors.textMuted,
  },
  labelActive: type.tabLabelActive,
});
