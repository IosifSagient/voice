import * as React from "react";
import { StyleSheet, View } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { SummaryChips } from "../src/components/SummaryChips";
import { colors } from "../src/config/theme";

function render(overdue: number, today: number, total: number) {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(SummaryChips, { overdue, today, total }));
  });
  return renderer;
}

const accessible = (renderer: ReactTestRenderer) =>
  renderer.root.findAll((node) => node.type === View && node.props.accessible === true);

const label = (renderer: ReactTestRenderer) => accessible(renderer)[0].props.accessibilityLabel;

const chipText = (renderer: ReactTestRenderer, testID: string) => {
  const collect = (node: unknown): string[] => {
    if (node == null) return [];
    if (typeof node === "string" || typeof node === "number") return [String(node)];
    if (Array.isArray(node)) return node.flatMap(collect);
    return collect((node as { children?: unknown }).children);
  };
  return collect(
    renderer.root
      .findAll((n) => n.props.testID === testID && typeof n.type === "string")[0]
      .children.map((child) => (typeof child === "string" ? child : { children: child.children }))
      .map((c) => c),
  ).join("");
};

describe("SummaryChips", () => {
  it("uses the plural forms", () => {
    const renderer = render(2, 3, 12);
    expect(chipText(renderer, "chip-overdue")).toBe("2 εκπρόθεσμες");
    expect(chipText(renderer, "chip-today")).toBe("3 σήμερα");
    expect(chipText(renderer, "chip-total")).toBe("12 εργασίες");
  });

  it("uses the singular forms", () => {
    const renderer = render(1, 1, 1);
    expect(chipText(renderer, "chip-overdue")).toBe("1 εκπρόθεσμη");
    expect(chipText(renderer, "chip-today")).toBe("1 σήμερα");
    expect(chipText(renderer, "chip-total")).toBe("1 εργασία");
  });

  it("hides a chip at 0", () => {
    const renderer = render(0, 2, 5);
    expect(renderer.root.findAllByProps({ testID: "chip-overdue" })).toHaveLength(0);
    expect(label(renderer)).toBe("2 σήμερα, 5 εργασίες");
  });

  it("renders nothing when all are 0", () => {
    expect(render(0, 0, 0).toJSON()).toBeNull();
  });

  it("is one accessibility element with a combined label", () => {
    const renderer = render(2, 3, 12);
    expect(accessible(renderer)).toHaveLength(1);
    expect(label(renderer)).toBe("2 εκπρόθεσμες, 3 σήμερα, 12 εργασίες");
  });

  it("wraps, at 32pt high and radius 16, on the spec's grounds", () => {
    const renderer = render(1, 1, 1);
    const row = StyleSheet.flatten(accessible(renderer)[0].props.style);
    expect(row.flexWrap).toBe("wrap");
    const chip = (id: string) =>
      StyleSheet.flatten(renderer.root.findAllByProps({ testID: id })[0].props.style);
    expect(chip("chip-total")).toMatchObject({
      minHeight: 32,
      borderRadius: 16,
      backgroundColor: colors.fill,
    });
    expect(chip("chip-overdue").backgroundColor).toBe(colors.overdueFill);
    expect(chip("chip-today").backgroundColor).toBe(colors.todayFill);
  });
});
