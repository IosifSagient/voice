import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { FloatingTabBar, type FloatingTab } from "../src/components/FloatingTabBar";
import { PressableScale } from "../src/components/PressableScale";
import { colors } from "../src/config/theme";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const mockAnimate = jest.fn((value: number) => value);
jest.mock("react-native-reanimated", () => ({
  ...jest.requireActual("react-native-reanimated"),
  __esModule: true,
  default: jest.requireActual("react-native-reanimated").default,
  withTiming: (value: number) => mockAnimate(value),
  withSpring: (value: number) => mockAnimate(value),
}));

const TABS: FloatingTab[] = [
  { key: "a", label: "Εργασίες", icon: "checkmark-done-outline" },
  { key: "b", label: "Σημειώσεις", icon: "document-text-outline" },
  { key: "c", label: "Chat", icon: "chatbubble-outline" },
];

function element(activeKey: string, onSelect = jest.fn(), onLongPress = jest.fn()) {
  return React.createElement(FloatingTabBar, {
    tabs: TABS,
    activeKey,
    onSelect,
    onLongPress,
    bottom: 34,
  });
}

function render(activeKey = "a", onSelect = jest.fn(), onLongPress = jest.fn()) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(element(activeKey, onSelect, onLongPress));
  });
  return renderer;
}

const tabs = (renderer: ReactTestRenderer) => renderer.root.findAllByType(PressableScale);
const selectedLabels = (renderer: ReactTestRenderer) =>
  tabs(renderer)
    .filter((tab) => tab.props.accessibilityState.selected)
    .map((tab) => tab.props.accessibilityLabel);
const pillColor = (renderer: ReactTestRenderer, index: number) =>
  StyleSheet.flatten(tabs(renderer)[index].props.contentStyle).backgroundColor;

beforeEach(() => mockAnimate.mockClear());

describe("FloatingTabBar", () => {
  it("renders three tabs with labels and the tab role inside a tablist", () => {
    const renderer = render();

    expect(tabs(renderer).map((tab) => tab.props.accessibilityLabel)).toEqual([
      "Εργασίες",
      "Σημειώσεις",
      "Chat",
    ]);
    expect(tabs(renderer).every((tab) => tab.props.accessibilityRole === "tab")).toBe(true);
    expect(renderer.root.findAllByType(View)[0].props.accessibilityRole).toBe("tablist");
    expect(
      renderer.root
        .findAllByType(Text)
        .map((text) => text.props.children)
        .filter(
          (children) => typeof children === "string" && TABS.some((t) => t.label === children),
        ),
    ).toEqual(["Εργασίες", "Σημειώσεις", "Chat"]);
  });

  it("marks only the active tab selected and gives only it the fill pill", () => {
    const renderer = render("b");

    expect(selectedLabels(renderer)).toEqual(["Σημειώσεις"]);
    expect(pillColor(renderer, 1)).toBe(colors.fill);
    expect(pillColor(renderer, 0)).toBeUndefined();
    expect(pillColor(renderer, 2)).toBeUndefined();
  });

  it("draws the active icon in accent and the others muted, at size 24", () => {
    const icons = render("b").root.findAllByType(Ionicons);

    expect(icons.map((icon) => [icon.props.name, icon.props.color, icon.props.size])).toEqual([
      ["checkmark-done-outline", colors.textMuted, 24],
      ["document-text-outline", colors.accent, 24],
      ["chatbubble-outline", colors.textMuted, 24],
    ]);
  });

  it("calls onSelect and onLongPress with the tab's key", () => {
    const onSelect = jest.fn();
    const onLongPress = jest.fn();
    const renderer = render("a", onSelect, onLongPress);

    act(() => tabs(renderer)[2].props.onPress());
    act(() => tabs(renderer)[1].props.onLongPress());

    expect(onSelect).toHaveBeenCalledWith("c");
    expect(onLongPress).toHaveBeenCalledWith("b");
  });

  it("swaps the pill with no animation when the selection changes", () => {
    const renderer = render("a");

    act(() => renderer.update(element("c")));

    expect(selectedLabels(renderer)).toEqual(["Chat"]);
    expect(pillColor(renderer, 2)).toBe(colors.fill);
    expect(pillColor(renderer, 0)).toBeUndefined();
    expect(mockAnimate).not.toHaveBeenCalled();
  });
});
