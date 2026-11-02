import * as React from "react";
import { Alert, Linking, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { SettingsScreen } from "../src/screens/SettingsScreen";
import { colors, radii, shadows, type } from "../src/config/theme";
import type { CalendarOption } from "../src/types/calendar";

// The real icon loads its font asynchronously, outside act().
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

const CALENDARS: CalendarOption[] = [
  { id: "a", title: "Προσωπικό", accountName: "iCloud", color: "#123456" },
  { id: "b", title: "Δουλειά", accountName: "Google", color: "#654321" },
];

type Props = React.ComponentProps<typeof SettingsScreen>;

function baseProps(overrides: Partial<Props> = {}): Props {
  return {
    lockAvailable: true,
    lockEnabled: false,
    onSetLockEnabled: jest.fn(),
    onSignOut: jest.fn(),
    calendarLoading: false,
    calendarPermissionGranted: true,
    calendarCanAskAgain: true,
    calendars: CALENDARS,
    selectedCalendarId: "a",
    calendarRePickNeeded: false,
    onRequestCalendarPermission: jest.fn(),
    onSelectCalendar: jest.fn(),
    notificationLoading: false,
    notificationPermissionGranted: true,
    notificationCanAskAgain: true,
    onRequestNotificationPermission: jest.fn(),
    ...overrides,
  };
}

function render(overrides: Partial<Props> = {}) {
  const props = baseProps(overrides);
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(SettingsScreen, props));
  });
  return { root: renderer.root, props };
}

const flat = (node: ReactTestInstance) => StyleSheet.flatten(node.props.style) ?? {};

function textNode(root: ReactTestInstance, content: string) {
  return root.findAll((n) => n.type === Text && n.props.children === content)[0];
}

// Every pressable, outermost first. Matched by its onPress, since the
// Pressable type isn't reliably the rendered node's type.
function pressables(root: ReactTestInstance) {
  return root.findAll((n) => typeof n.props.onPress === "function" && typeof n.type !== "string");
}

function hasText(node: ReactTestInstance, match: (text: string) => boolean) {
  return node.findAll((n) => n.type === Text && typeof n.props.children === "string" && match(n.props.children)).length > 0;
}

// The outermost pressable whose subtree holds the given text.
function pressableWith(root: ReactTestInstance, content: string) {
  return pressables(root).find((p) => hasText(p, (t) => t === content))!;
}

// Every outermost pressable holding the given text, in tree order.
function pressablesWith(root: ReactTestInstance, content: string) {
  const all = pressables(root).filter((p) => hasText(p, (t) => t === content));
  return all.filter((p) => !all.some((q) => q !== p && q.findAll((n) => n === p).length > 0));
}

function allViews(root: ReactTestInstance) {
  return root.findAllByType(View);
}

describe("SettingsScreen layout", () => {
  it("scrolls inside the 24 gutter on paper", () => {
    const scroll = render().root.findByType(ScrollView);
    expect(StyleSheet.flatten(scroll.props.style).backgroundColor).toBe(colors.bg);
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      paddingHorizontal: 24,
    });
  });

  it("draws no cards: no card ground, card shadow or card radius", () => {
    for (const view of allViews(render().root)) {
      const style = flat(view);
      expect(style.backgroundColor).not.toBe(colors.bgCard);
      expect(style.borderRadius).not.toBe(radii.cardSm);
      expect(style.shadowOpacity).not.toBe(shadows.light.card.shadowOpacity);
    }
  });

  it("divides rows with hairlines in the border colour", () => {
    const row = flat(pressableWith(render().root, "Αποσύνδεση").findAllByType(View)[0]);
    expect(row).toMatchObject({
      minHeight: 44,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    });
  });

  it("labels the sections with the section style, including Ασφάλεια", () => {
    const { root } = render();
    for (const title of ["Ασφάλεια", "Ημερολόγιο", "Ειδοποιήσεις"]) {
      expect(flat(textNode(root, title))).toMatchObject({
        fontFamily: type.section.fontFamily,
        fontSize: type.section.fontSize,
        color: colors.textSecondary,
      });
    }
  });

  it("hides the Ασφάλεια section when the lock is unavailable", () => {
    expect(textNode(render({ lockAvailable: false }).root, "Ασφάλεια")).toBeUndefined();
  });

  it("sets row labels in body and ink, hints in meta and muted", () => {
    const { root } = render();
    expect(flat(textNode(root, "Face ID / Κωδικός"))).toMatchObject({
      fontFamily: type.homeBody.fontFamily,
      fontSize: type.homeBody.fontSize,
      color: colors.text,
    });
    expect(flat(textNode(root, "Απαιτεί επαλήθευση κατά την επιστροφή στην εφαρμογή."))).toMatchObject({
      fontFamily: type.homeMeta.fontFamily,
      fontSize: type.homeMeta.fontSize,
      color: colors.textMuted,
    });
  });

  it("shows the re-pick warning in textSecondary", () => {
    const warning = textNode(
      render({ calendarRePickNeeded: true }).root,
      "Το προηγούμενο ημερολόγιο δεν είναι πια διαθέσιμο. Επιλέξτε ένα νέο.",
    );
    expect(flat(warning)).toMatchObject({ fontSize: type.homeMeta.fontSize, color: colors.textSecondary });
  });

  it("tints the switch ink when on and checkRing when off", () => {
    const sw = render().root.findByType(Switch);
    expect(sw.props.trackColor).toEqual({ false: colors.checkRing, true: colors.text });
    expect(sw.props.ios_backgroundColor).toBe(colors.checkRing);
  });

  it("still toggles the lock through onSetLockEnabled", () => {
    const { root, props } = render();
    act(() => {
      root.findByType(Switch).props.onValueChange(true);
    });
    expect(props.onSetLockEnabled).toHaveBeenCalledWith(true);
  });
});

describe("SettingsScreen calendars", () => {
  it("checks only the selected calendar, in ink", () => {
    const { root } = render();
    expect(pressableWith(root, "Προσωπικό").findAllByType(Ionicons)).toHaveLength(1);
    expect(pressableWith(root, "Προσωπικό").findByType(Ionicons).props).toMatchObject({
      name: "checkmark",
      color: colors.text,
    });
    expect(pressableWith(root, "Δουλειά").findAllByType(Ionicons)).toHaveLength(0);
  });

  it("keeps each calendar's colour dot, hidden from accessibility", () => {
    const dots = render().root.findAllByType(View).filter((n) => n.props.testID === "calendar-dot");
    expect(dots).toHaveLength(2);
    expect(flat(dots[0]).backgroundColor).toBe("#123456");
    expect(dots[0].props.accessibilityElementsHidden).toBe(true);
    expect(dots[0].props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("selects a calendar on press", () => {
    const { root, props } = render();
    act(() => {
      pressableWith(root, "Δουλειά").props.onPress();
    });
    expect(props.onSelectCalendar).toHaveBeenCalledWith("b");
  });

  it("says so when no calendar is writable", () => {
    const hint = textNode(render({ calendars: [] }).root, "Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής.");
    expect(flat(hint)).toMatchObject({ fontSize: type.homeMeta.fontSize, color: colors.textMuted });
  });

  it("renders no calendar rows or permission rows while loading", () => {
    const { root } = render({ calendarLoading: true });
    expect(textNode(root, "Προσωπικό")).toBeUndefined();
    expect(textNode(root, "Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής.")).toBeUndefined();
  });
});

describe("SettingsScreen notifications", () => {
  it("shows Ενεργές as plain textSecondary text, with no glowing dot", () => {
    const { root } = render();
    expect(flat(textNode(root, "Ενεργές")).color).toBe(colors.textSecondary);
    for (const view of allViews(root)) {
      expect(flat(view).shadowColor).toBeUndefined();
    }
  });
});

describe("SettingsScreen actions", () => {
  afterEach(() => jest.restoreAllMocks());

  it("draws sign-out as the destructive text row", () => {
    expect(flat(textNode(render().root, "Αποσύνδεση"))).toMatchObject({
      fontFamily: type.button.fontFamily,
      fontSize: type.button.fontSize,
      color: colors.overdue,
    });
  });

  it("confirms sign-out with the same alert, and signs out on confirm", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { root, props } = render();
    act(() => {
      pressableWith(root, "Αποσύνδεση").props.onPress();
    });
    expect(alert).toHaveBeenCalledWith("Αποσύνδεση;", undefined, [
      { text: "Άκυρο", style: "cancel" },
      { text: "Αποσύνδεση", style: "destructive", onPress: props.onSignOut },
    ]);
    alert.mock.calls[0][2]![1].onPress!();
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
  });

  it("requests each permission while it can still ask", () => {
    const { root, props } = render({
      calendarPermissionGranted: false,
      notificationPermissionGranted: false,
    });
    const [calendarRow, notificationRow] = pressablesWith(root, "Παραχώρηση πρόσβασης");
    act(() => {
      calendarRow.props.onPress();
    });
    act(() => {
      notificationRow.props.onPress();
    });
    expect(props.onRequestCalendarPermission).toHaveBeenCalledTimes(1);
    expect(props.onRequestNotificationPermission).toHaveBeenCalledTimes(1);
  });

  it("opens the OS settings once a permission is determined", () => {
    const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    const { root } = render({
      calendarPermissionGranted: false,
      calendarCanAskAgain: false,
      notificationPermissionGranted: false,
      notificationCanAskAgain: false,
    });
    const rows = pressablesWith(root, "Άνοιγμα Ρυθμίσεων");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      act(() => {
        row.props.onPress();
      });
    }
    expect(openSettings).toHaveBeenCalledTimes(2);
  });

  it("keeps the Google help text opening app-settings:", () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    const { root } = render();
    const help = pressables(root).find((p) => hasText(p, (t) => t.includes("Google Calendar")))!;
    act(() => {
      help.props.onPress();
    });
    expect(openURL).toHaveBeenCalledWith("app-settings:");
  });
});
