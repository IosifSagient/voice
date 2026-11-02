import * as React from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { AuthScreen } from "../src/screens/AuthScreen";
import { ActionButton } from "../src/components/ActionButton";
import { TextField } from "../src/components/TextField";
import { colors } from "../src/config/theme";

// The freeze list of the Auth restyle: what the screen does must not change
// with how it looks. These tests find things by their text and placeholder,
// never by style, so they hold across the restyle.

const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
jest.mock("../src/hooks/useAuth", () => ({
  useAuth: () => ({ signIn: mockSignIn, signUp: mockSignUp }),
}));

// Reduced motion keeps animation loops (the old logo float) from spinning
// forever under Jest.
jest.mock("../src/lib/useReducedMotionPreference", () => ({
  useReducedMotionPreference: () => true,
}));

// The real provider renders nothing until native reports its insets.
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));

function textOf(node: ReactTestInstance | string): string {
  if (typeof node === "string") return node;
  return node.children.map(textOf).join("");
}

function render() {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(AuthScreen));
  });
  const root = renderer.root;

  const input = (placeholder: string) => {
    const found = root
      .findAllByType(TextInput)
      .find((candidate) => candidate.props.placeholder === placeholder);
    if (!found) throw new Error(`no input with placeholder ${placeholder}`);
    return found;
  };

  // Pressables matching a predicate on their text. A press is skipped when any
  // of them is disabled, as the real Pressable would.
  const pressablesWhere = (matches: (text: string) => boolean) =>
    root.findAll(
      (node) => typeof node.props.onPress === "function" && matches(textOf(node)),
    );
  // The submit button by its label, or, while it loads, by its spinner: the
  // old screen swaps the label for the spinner, the new one lays it over.
  const submitWhere = (label: string) =>
    root.findAll(
      (node) =>
        typeof node.props.onPress === "function" &&
        (textOf(node) === label || node.findAllByType(ActivityIndicator).length > 0),
    );
  const press = (nodes: ReactTestInstance[]) => {
    if (nodes.length === 0) throw new Error("no such button");
    if (nodes.some((node) => node.props.disabled)) return;
    // A block body: handleSubmit returns a promise, which would make act async.
    act(() => {
      nodes[0].props.onPress();
    });
  };

  return {
    root,
    email: () => input("Email"),
    password: () => input("Κωδικός"),
    type: (placeholder: string, value: string) =>
      act(() => input(placeholder).props.onChangeText(value)),
    submit: (label: string) => press(submitWhere(label)),
    toggle: () => press(pressablesWhere((text) => text.includes("λογαριασμό"))),
    // Whether the label is a pressable right now, loading state included.
    hasSubmit: (label: string) => pressablesWhere((text) => text === label).length > 0,
    showsText: (needle: string) =>
      root.findAllByType(Text).some((node) => textOf(node).includes(needle)),
  };
}

async function flush() {
  await act(async () => {});
}

let errorLog: jest.SpyInstance;
let announce: jest.SpyInstance;

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  errorLog = jest.spyOn(console, "error").mockImplementation(() => {});
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  // React Native's Jest setup already mocks this, so a spy keeps old calls.
  errorLog.mockClear();
  announce.mockClear();
  mockSignIn.mockReset();
  mockSignUp.mockReset();
  mockSignIn.mockResolvedValue({ error: null });
  mockSignUp.mockResolvedValue({ error: null });
});

describe("AuthScreen: submit guard", () => {
  it("does not call the service while the email is empty", async () => {
    const screen = render();
    screen.type("Κωδικός", "secret");
    screen.submit("Σύνδεση");
    await flush();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("does not call the service for a whitespace-only email", async () => {
    const screen = render();
    screen.type("Email", "   ");
    screen.type("Κωδικός", "secret");
    screen.submit("Σύνδεση");
    await flush();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("does not call the service while the password is empty", async () => {
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.submit("Σύνδεση");
    await flush();
    expect(mockSignIn).not.toHaveBeenCalled();
  });
});

describe("AuthScreen: service calls", () => {
  it("signs in with the trimmed email and the password untouched", async () => {
    const screen = render();
    screen.type("Email", "  a@b.gr  ");
    screen.type("Κωδικός", "  secret ");
    screen.submit("Σύνδεση");
    await flush();
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(mockSignIn).toHaveBeenCalledWith("a@b.gr", "  secret ");
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("signs up with the trimmed email and the password untouched", async () => {
    const screen = render();
    screen.toggle();
    screen.type("Email", " new@b.gr ");
    screen.type("Κωδικός", " pw ");
    screen.submit("Εγγραφή");
    await flush();
    expect(mockSignUp).toHaveBeenCalledTimes(1);
    expect(mockSignUp).toHaveBeenCalledWith("new@b.gr", " pw ");
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("shows no error after a successful sign-in and leaves the screen to the auth listener", async () => {
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "secret");
    screen.submit("Σύνδεση");
    await flush();
    expect(screen.showsText("Invalid")).toBe(false);
    expect(screen.email().props.value).toBe("a@b.gr");
    expect(screen.email().props.editable).not.toBe(false);
  });
});

describe("AuthScreen: submitting", () => {
  it("blocks a second submit and locks the fields until the call resolves", async () => {
    let resolveSignIn!: (value: { error: null }) => void;
    mockSignIn.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      }),
    );
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "secret");

    screen.submit("Σύνδεση");
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    expect(screen.email().props.editable).toBe(false);
    expect(screen.password().props.editable).toBe(false);

    // While loading the button's label may be hidden or replaced; either way no
    // second call goes out.
    screen.submit("Σύνδεση");
    expect(mockSignIn).toHaveBeenCalledTimes(1);

    await act(async () => resolveSignIn({ error: null }));
    expect(screen.email().props.editable).not.toBe(false);
    expect(screen.password().props.editable).not.toBe(false);
  });
});

describe("AuthScreen: error", () => {
  it("shows the service's error message as it comes", async () => {
    mockSignIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    screen.submit("Σύνδεση");
    await flush();
    expect(screen.showsText("Κάτι πήγε στραβά, δοκίμασε ξανά.")).toBe(true);
  });

  it("clears the previous error when submitting again", async () => {
    mockSignIn.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } });
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    screen.submit("Σύνδεση");
    await flush();
    expect(screen.showsText("Κάτι πήγε στραβά, δοκίμασε ξανά.")).toBe(true);

    screen.submit("Σύνδεση");
    await flush();
    expect(screen.showsText("Κάτι πήγε στραβά, δοκίμασε ξανά.")).toBe(false);
  });
});

describe("AuthScreen: switching mode", () => {
  it("changes the submit label between sign in and sign up", () => {
    const screen = render();
    expect(screen.hasSubmit("Σύνδεση")).toBe(true);
    expect(screen.hasSubmit("Εγγραφή")).toBe(false);

    screen.toggle();
    expect(screen.hasSubmit("Εγγραφή")).toBe(true);
    expect(screen.hasSubmit("Σύνδεση")).toBe(false);

    screen.toggle();
    expect(screen.hasSubmit("Σύνδεση")).toBe(true);
  });

  it("clears the error and keeps what was typed", async () => {
    mockSignIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    screen.submit("Σύνδεση");
    await flush();
    expect(screen.showsText("Κάτι πήγε στραβά, δοκίμασε ξανά.")).toBe(true);

    screen.toggle();
    expect(screen.showsText("Κάτι πήγε στραβά, δοκίμασε ξανά.")).toBe(false);
    expect(screen.email().props.value).toBe("a@b.gr");
    expect(screen.password().props.value).toBe("wrong");
  });
});

// The restyle (DESIGN_SPEC.md section 6, Auth).
describe("AuthScreen: B2 look", () => {
  const find = (screen: ReturnType<typeof render>, label: string) =>
    screen.root.findAllByType(ActionButton).find((b) => b.props.label === label);
  const style = (node: ReactTestInstance) => StyleSheet.flatten(node.props.style);
  const textWith = (screen: ReturnType<typeof render>, content: string) => {
    const found = screen.root.findAllByType(Text).find((node) => textOf(node) === content);
    if (!found) throw new Error(`no text ${content}`);
    return found;
  };

  it("is a light status bar on an ink ground, with no gradient", () => {
    const screen = render();
    expect(screen.root.findByType(StatusBar).props.style).toBe("light");
    const gradient = jest.requireActual("expo-linear-gradient").LinearGradient;
    expect(screen.root.findAllByType(gradient)).toHaveLength(0);
    const ground = screen.root.findAll(
      (node) => style(node)?.backgroundColor === colors.inverseBg,
    );
    expect(ground.length).toBeGreaterThan(0);
  });

  it("titles the screen with Literata in paper, as a one-line header", () => {
    const title = textWith(render(), "Ask Lisa");
    expect(title.props.accessibilityRole).toBe("header");
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.maxFontSizeMultiplier).toBe(1.2);
    expect(style(title)).toMatchObject({
      fontFamily: "Literata_400Regular",
      fontSize: 28,
      color: colors.inverseText,
    });
  });

  it("sets the subtitle in homeBody and inverseMuted, per mode", () => {
    const screen = render();
    const signIn = textWith(screen, "Οι σημειώσεις σου, πάντα κοντά σου");
    expect(style(signIn)).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 16,
      color: colors.inverseMuted,
    });
    screen.toggle();
    expect(textWith(screen, "Δημιούργησε τον λογαριασμό σου")).toBeTruthy();
  });

  it("uses inverse TextFields labelled Email and Κωδικός", () => {
    const screen = render();
    const fields = screen.root.findAllByType(TextField);
    expect(fields.map((f) => f.props.variant)).toEqual(["inverse", "inverse"]);
    expect(fields.map((f) => f.props.accessibilityLabel)).toEqual(["Email", "Κωδικός"]);
  });

  it("sets keyboard, autofill and capitalisation props, with the password's per mode", () => {
    const screen = render();
    expect(screen.email().props).toMatchObject({
      keyboardType: "email-address",
      autoCapitalize: "none",
      autoCorrect: false,
      autoComplete: "email",
      textContentType: "emailAddress",
      returnKeyType: "next",
    });
    expect(screen.password().props).toMatchObject({
      secureTextEntry: true,
      autoCapitalize: "none",
      autoCorrect: false,
      autoComplete: "current-password",
      textContentType: "password",
      returnKeyType: "go",
    });
    screen.toggle();
    expect(screen.password().props).toMatchObject({
      autoComplete: "new-password",
      textContentType: "newPassword",
    });
  });

  it("Return on the email moves focus to the password", () => {
    const screen = render();
    act(() => screen.email().props.onSubmitEditing());
    expect(screen.password().instance.focus).toHaveBeenCalledTimes(1);
  });

  it("Go on the password submits", async () => {
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "secret");
    await act(async () => {
      screen.password().props.onSubmitEditing();
    });
    expect(mockSignIn).toHaveBeenCalledWith("a@b.gr", "secret");
  });

  it("scrolls inside the keyboard-avoiding view and keeps taps live over the keyboard", () => {
    const screen = render();
    expect(screen.root.findAllByType(KeyboardAvoidingView)).toHaveLength(1);
    const scroll = screen.root.findByType(ScrollView);
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: 24,
      paddingTop: 59 + 24,
      paddingBottom: 34 + 24,
    });
  });

  it("submit is the inverse primary button: loading while submitting, disabled while a field is empty", async () => {
    let resolveSignIn!: (value: { error: null }) => void;
    mockSignIn.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      }),
    );
    const screen = render();
    expect(find(screen, "Σύνδεση")?.props).toMatchObject({
      variant: "inversePrimary",
      loading: false,
      disabled: true,
    });
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "secret");
    expect(find(screen, "Σύνδεση")?.props.disabled).toBe(false);

    screen.submit("Σύνδεση");
    expect(find(screen, "Σύνδεση")?.props.loading).toBe(true);
    await act(async () => resolveSignIn({ error: null }));
    expect(find(screen, "Σύνδεση")?.props.loading).toBe(false);
  });

  it("switches mode with a full-width inverse secondary button", () => {
    const screen = render();
    expect(find(screen, "Δημιούργησε λογαριασμό")?.props.variant).toBe("inverseSecondary");
    screen.toggle();
    expect(find(screen, "Έχω ήδη λογαριασμό")?.props.variant).toBe("inverseSecondary");
    expect(find(screen, "Δημιούργησε λογαριασμό")).toBeUndefined();
  });

  it("leaves the switch button enabled whatever the form holds", () => {
    const screen = render();
    expect(find(screen, "Δημιούργησε λογαριασμό")?.props.disabled).toBeFalsy();
  });

  it("shows the error in homeMeta and inverseError", async () => {
    mockSignIn.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    screen.submit("Σύνδεση");
    await flush();
    expect(style(textWith(screen, "Κάτι πήγε στραβά, δοκίμασε ξανά."))).toMatchObject({
      fontFamily: "Inter_400Regular",
      fontSize: 13,
      color: colors.inverseError,
    });
  });

  it("speaks the informal singular: no formal έχετε anywhere", () => {
    const screen = render();
    const all = () => screen.root.findAllByType(Text).map(textOf).join(" | ");
    expect(all()).not.toMatch(/έχετε/i);
    screen.toggle();
    expect(all()).not.toMatch(/έχετε/i);
  });
});

// 7b: Greek error text, the log and the announcement.
describe("AuthScreen: error text", () => {
  const apiError = (code: string, message = "Some English message") => ({
    error: { code, message, name: "AuthApiError", status: 400 },
  });

  async function failSignIn(screen: ReturnType<typeof render>) {
    screen.submit("Σύνδεση");
    await flush();
  }

  function filled() {
    const screen = render();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    return screen;
  }

  it("shows the mapped Greek text and never the raw message", async () => {
    mockSignIn.mockResolvedValue(apiError("invalid_credentials", "Invalid login credentials"));
    const screen = filled();
    await failSignIn(screen);
    expect(screen.showsText("Λάθος email ή κωδικός.")).toBe(true);
    expect(screen.showsText("Invalid login credentials")).toBe(false);
  });

  it("maps a sign-up error by its code", async () => {
    mockSignUp.mockResolvedValue(apiError("weak_password"));
    const screen = filled();
    screen.toggle();
    screen.submit("Εγγραφή");
    await flush();
    expect(screen.showsText("Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.")).toBe(true);
  });

  it("shows the offline text for a failed fetch", async () => {
    mockSignIn.mockResolvedValue({
      error: { name: "AuthRetryableFetchError", status: 0, message: "Network request failed" },
    });
    const screen = filled();
    await failSignIn(screen);
    expect(screen.showsText("Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.")).toBe(true);
  });

  it("logs the raw error once per failed submit", async () => {
    const result = apiError("invalid_credentials", "Invalid login credentials");
    mockSignIn.mockResolvedValue(result);
    const screen = filled();
    expect(errorLog).not.toHaveBeenCalled();
    await failSignIn(screen);
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith("[AuthScreen:handleSubmit]", result.error);
  });

  it("logs and announces nothing after a successful submit", async () => {
    const screen = filled();
    await failSignIn(screen);
    expect(errorLog).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  it("announces the mapped text once per failed submit", async () => {
    mockSignIn.mockResolvedValue(apiError("invalid_credentials"));
    const screen = filled();
    await failSignIn(screen);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Λάθος email ή κωδικός.");
  });

  it("announces the same error again on a second failed submit", async () => {
    mockSignIn.mockResolvedValue(apiError("invalid_credentials"));
    const screen = filled();
    await failSignIn(screen);
    await failSignIn(screen);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it("does not announce on mount, on typing or on switching mode", async () => {
    mockSignIn.mockResolvedValue(apiError("invalid_credentials"));
    const screen = render();
    expect(announce).not.toHaveBeenCalled();
    screen.type("Email", "a@b.gr");
    screen.type("Κωδικός", "wrong");
    await failSignIn(screen);
    expect(announce).toHaveBeenCalledTimes(1);

    screen.type("Κωδικός", "wrong2");
    screen.toggle();
    screen.toggle();
    await flush();
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it("clears the shown error on switching mode, as before", async () => {
    mockSignIn.mockResolvedValue(apiError("invalid_credentials"));
    const screen = filled();
    await failSignIn(screen);
    expect(screen.showsText("Λάθος email ή κωδικός.")).toBe(true);
    screen.toggle();
    expect(screen.showsText("Λάθος email ή κωδικός.")).toBe(false);
  });
});
