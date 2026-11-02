import * as React from "react";
import { StyleSheet, TextInput } from "react-native";
import Animated from "react-native-reanimated";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { TextField } from "../src/components/TextField";
import { useFocusGlow } from "../src/lib/useFocusGlow";
import { colors, shadows } from "../src/config/theme";

// Records what TextField hands the shared glow, and returns a marker style so
// the test can see that style reach the field box.
jest.mock("../src/lib/useFocusGlow", () => ({
  useFocusGlow: jest.fn(() => ({ testGlow: true })),
}));

const mockGlow = useFocusGlow as jest.Mock;

function render(props: Partial<React.ComponentProps<typeof TextField>> = {}) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(TextField, { accessibilityLabel: "Περίληψη", ...props }),
    );
  });
  const root = renderer.root;
  return {
    input: root.findByType(TextInput),
    box: () => StyleSheet.flatten(root.findByType(Animated.View).props.style),
  };
}

beforeEach(() => mockGlow.mockClear());

describe("TextField", () => {
  it("uses ink2 for the placeholder and homeBody's family and size", () => {
    const { input } = render({ placeholder: "Σύνοψη σημείωσης…" });
    expect(input.props.placeholderTextColor).toBe(colors.textSecondary);
    expect(input.props.placeholder).toBe("Σύνοψη σημείωσης…");
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 16,
      color: colors.text,
    });
  });

  it("passes the accessibility label and other props to the input", () => {
    const onChangeText = jest.fn();
    const { input } = render({ value: "x", onChangeText, testID: "field", returnKeyType: "done" });
    expect(input.props.accessibilityLabel).toBe("Περίληψη");
    expect(input.props.testID).toBe("field");
    expect(input.props.value).toBe("x");
    expect(input.props.returnKeyType).toBe("done");
    input.props.onChangeText("y");
    expect(onChangeText).toHaveBeenCalledWith("y");
  });

  it("single-line: bgCard ground, field radius, field height and no lineHeight", () => {
    const { input, box } = render();
    expect(box()).toMatchObject({
      backgroundColor: colors.bgCard,
      borderRadius: 22,
      borderWidth: 1,
    });
    const style = StyleSheet.flatten(input.props.style);
    expect(input.props.multiline).toBe(false);
    expect(style.minHeight).toBe(42);
    expect(style.lineHeight).toBeUndefined();
  });

  it("multi-line: fieldMultiline radius, the given minHeight, top-aligned", () => {
    const { input, box } = render({ multiline: true, minHeight: 220 });
    expect(box()).toMatchObject({ backgroundColor: colors.bgCard, borderRadius: 16 });
    expect(input.props.multiline).toBe(true);
    expect(input.props.textAlignVertical).toBe("top");
    expect(StyleSheet.flatten(input.props.style).minHeight).toBe(220);
  });

  it("multi-line: caps the field at the given maxHeight", () => {
    const { input } = render({ multiline: true, maxHeight: 120 });
    expect(StyleSheet.flatten(input.props.style).maxHeight).toBe(120);
  });

  it("leaves maxHeight unset when the caller gives none", () => {
    const multi = render({ multiline: true, minHeight: 72 });
    expect(StyleSheet.flatten(multi.input.props.style).maxHeight).toBeUndefined();
    const single = render({ maxHeight: 120 });
    expect(StyleSheet.flatten(single.input.props.style).maxHeight).toBeUndefined();
  });

  it("hands the inner TextInput to a ref, so a caller can focus it", () => {
    const ref = React.createRef<TextInput>();
    const { input } = render({ ref });
    expect(ref.current).toBe(input.instance);
    act(() => ref.current?.focus());
    expect(input.instance.focus).toHaveBeenCalledTimes(1);
  });

  it("wires the focus glow: bgCard rest border, accent focus border, floating shadow", () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const { input, box } = render({ onFocus, onBlur });

    expect(mockGlow).toHaveBeenLastCalledWith(
      false,
      {
        restColor: colors.bgCard,
        focusColor: colors.accent,
        restShadowOpacity: 0,
        focusShadowOpacity: shadows.floating.shadowOpacity,
      },
      200,
    );
    expect(box()).toMatchObject({ testGlow: true });

    act(() => input.props.onFocus({}));
    expect(mockGlow.mock.lastCall[0]).toBe(true);
    expect(onFocus).toHaveBeenCalled();

    act(() => input.props.onBlur({}));
    expect(mockGlow.mock.lastCall[0]).toBe(false);
    expect(onBlur).toHaveBeenCalled();
  });
});

describe("TextField inverse variant", () => {
  it("draws inverseFill with inverseText and an inverseMuted placeholder", () => {
    const { input, box } = render({ variant: "inverse", placeholder: "Email" });
    expect(box()).toMatchObject({
      backgroundColor: colors.inverseFill,
      borderRadius: 22,
      borderWidth: 1,
    });
    expect(input.props.placeholderTextColor).toBe(colors.inverseMuted);
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 16,
      color: colors.inverseText,
    });
  });

  it("focuses with a border-only crossfade: inverseHairline to inverseText, no shadow", () => {
    const { input } = render({ variant: "inverse" });
    expect(mockGlow).toHaveBeenLastCalledWith(
      false,
      {
        restColor: colors.inverseHairline,
        focusColor: colors.inverseText,
        restShadowOpacity: 0,
        focusShadowOpacity: 0,
      },
      200,
    );
    act(() => input.props.onFocus({}));
    expect(mockGlow.mock.lastCall[0]).toBe(true);
  });

  it("multi-line keeps the fieldMultiline radius on inverseFill", () => {
    const { input, box } = render({ variant: "inverse", multiline: true, minHeight: 72 });
    expect(box()).toMatchObject({
      backgroundColor: colors.inverseFill,
      borderRadius: 16,
    });
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      color: colors.inverseText,
      minHeight: 72,
    });
  });

  it("the light variant, named or by default, takes no inverse colour", () => {
    for (const props of [{}, { variant: "light" as const }]) {
      const { input, box } = render({ ...props, placeholder: "x" });
      expect(box().backgroundColor).toBe(colors.bgCard);
      expect(input.props.placeholderTextColor).toBe(colors.textSecondary);
      expect(StyleSheet.flatten(input.props.style).color).toBe(colors.text);
      expect(mockGlow.mock.lastCall[1]).toEqual({
        restColor: colors.bgCard,
        focusColor: colors.accent,
        restShadowOpacity: 0,
        focusShadowOpacity: shadows.floating.shadowOpacity,
      });
    }
  });
});
