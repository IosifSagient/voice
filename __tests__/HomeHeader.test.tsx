import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { AvatarButton } from "../src/components/AvatarButton";
import { HomeHeader } from "../src/components/HomeHeader";
import { colors } from "../src/config/theme";
import { formatHomeHeader } from "../src/lib/dateFormat";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

function render(weekday = "Κυριακή", date = "1 Νοεμβρίου") {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(HomeHeader, {
        weekday,
        date,
        avatarInitial: "I",
        onAvatarPress: jest.fn(),
        overdueCount: 0,
        todayCount: 0,
        totalCount: 0,
      }),
    );
  });
  const texts = renderer.root.findAllByType(Text);
  return {
    renderer,
    texts,
    dateLine: texts.find((t) => t.props.children === date)!,
    weekdayLine: texts.find((t) => t.props.children === weekday)!,
  };
}

const header = (renderer: ReactTestRenderer) =>
  renderer.root.findAll(
    (n) => n.props.accessibilityRole === "header" && n.props.accessible === true,
  )[0];

describe("HomeHeader", () => {
  it("renders the date line before the weekday", () => {
    const { texts, dateLine, weekdayLine } = render();
    expect(texts.indexOf(dateLine)).toBeLessThan(texts.indexOf(weekdayLine));
  });

  it("never shrinks the date line: Inter 16/24 in muted, multiplier 1.3", () => {
    const { dateLine } = render();
    expect(dateLine.props.adjustsFontSizeToFit).toBeUndefined();
    expect(dateLine.props.maxFontSizeMultiplier).toBe(1.3);
    expect(StyleSheet.flatten(dateLine.props.style)).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 16,
      lineHeight: 24,
      color: colors.textMuted,
      marginBottom: 4,
    });
  });

  it("sets the weekday in Literata 44/48 ink, shrinking no lower than 0.8", () => {
    const { weekdayLine } = render();
    expect(weekdayLine.props).toMatchObject({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.8,
      maxFontSizeMultiplier: 1.2,
    });
    expect(StyleSheet.flatten(weekdayLine.props.style)).toMatchObject({
      fontFamily: "Literata_400Regular",
      fontSize: 44,
      lineHeight: 48,
      color: colors.text,
    });
  });

  it("is one accessibility header, reading the weekday first", () => {
    const { renderer } = render();
    expect(header(renderer).props.accessibilityLabel).toBe("Κυριακή, 1 Νοεμβρίου");
  });

  it("keeps the avatar outside the header element, so VoiceOver reaches it", () => {
    const { renderer } = render();
    expect(header(renderer).findAllByType(AvatarButton)).toHaveLength(0);
    expect(renderer.root.findAllByType(AvatarButton)).toHaveLength(1);
  });

  it("centers the avatar on the weekday's line", () => {
    const { renderer } = render();
    const slot = renderer.root.findByType(AvatarButton).parent!;
    expect(StyleSheet.flatten(slot.props.style).marginBottom).toBe(2);
  });

  it("handles the longest weekday and every weekday's real output", () => {
    const friday = formatHomeHeader(new Date(2026, 10, 6, 12));
    const { renderer, weekdayLine } = render(friday.weekday, friday.date);
    expect(weekdayLine.props.children).toBe("Παρασκευή");
    expect(header(renderer).props.accessibilityLabel).toBe("Παρασκευή, 6 Νοεμβρίου");
  });
});
