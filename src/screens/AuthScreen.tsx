import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  SafeAreaProvider,
  initialWindowMetrics,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useAuth } from "../hooks/useAuth";
import { ActionButton } from "../components/ActionButton";
import { TextField } from "../components/TextField";
import { authErrorMessage } from "../lib/authErrorMessage";
import { colors, spacing, type } from "../config/theme";

const TITLE_MAX_FONT_SCALE = 1.2;

// Auth renders above the unlocked branch's safe-area provider (App.tsx), so it
// brings its own.
export function AuthScreen() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AuthForm />
    </SafeAreaProvider>
  );
}

// DESIGN_SPEC.md section 6, Auth: an inverse screen, with no card and no gradient.
function AuthForm() {
  const { signIn, signUp } = useAuth();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);

  const signingUp = mode === "signUp";
  const cannotSubmit = !email.trim() || !password;

  const handleSubmit = async () => {
    if (!email.trim() || !password) return;
    setError(null);
    setSubmitting(true);
    const { error: authError } =
      mode === "signIn"
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password);
    setSubmitting(false);
    if (authError) {
      // The screen shows Greek copy, never the service's message; the raw
      // error goes to the log. Announced here, once per failed submit, so a
      // re-render or a mode switch never repeats it.
      console.error("[AuthScreen:handleSubmit]", authError);
      const message = authErrorMessage(authError);
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    }
  };

  const toggleMode = () => {
    setMode((m) => (m === "signIn" ? "signUp" : "signIn"));
    setError(null);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: insets.top + spacing.xl,
              paddingBottom: insets.bottom + spacing.xl,
            },
          ]}
        >
          <Text
            style={styles.title}
            accessibilityRole="header"
            numberOfLines={1}
            maxFontSizeMultiplier={TITLE_MAX_FONT_SCALE}
          >
            Ask Lisa
          </Text>
          <Text style={styles.subtitle}>
            {signingUp
              ? "Δημιούργησε τον λογαριασμό σου"
              : "Οι σημειώσεις σου, πάντα κοντά σου"}
          </Text>

          <TextField
            variant="inverse"
            accessibilityLabel="Email"
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!submitting}
            style={styles.field}
          />
          <TextField
            ref={passwordRef}
            variant="inverse"
            accessibilityLabel="Κωδικός"
            placeholder="Κωδικός"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={signingUp ? "new-password" : "current-password"}
            textContentType={signingUp ? "newPassword" : "password"}
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            editable={!submitting}
            style={styles.field}
          />

          {error != null && <Text style={styles.error}>{error}</Text>}

          <ActionButton
            variant="inversePrimary"
            label={signingUp ? "Εγγραφή" : "Σύνδεση"}
            onPress={handleSubmit}
            loading={submitting}
            disabled={cannotSubmit}
          />
          <ActionButton
            variant="inverseSecondary"
            label={signingUp ? "Έχω ήδη λογαριασμό" : "Δημιούργησε λογαριασμό"}
            onPress={toggleMode}
            style={styles.secondary}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.inverseBg,
  },
  kav: {
    flex: 1,
  },
  // Centred while it fits, scrolls when it doesn't.
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
  },
  title: {
    ...type.displaySmall,
    color: colors.inverseText,
  },
  subtitle: {
    ...type.homeBody,
    color: colors.inverseMuted,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  field: {
    marginBottom: spacing.md,
  },
  error: {
    ...type.homeMeta,
    color: colors.inverseError,
    marginBottom: spacing.md,
  },
  secondary: {
    marginTop: spacing.sm,
  },
});
