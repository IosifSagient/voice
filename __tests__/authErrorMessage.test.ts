import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthUnknownError,
  AuthWeakPasswordError,
} from "@supabase/supabase-js";
import { AUTH_ERROR_FALLBACK, authErrorMessage } from "../src/lib/authErrorMessage";

// Errors are built with auth-js's own classes, so the shapes are the ones the
// installed SDK produces, not guesses.
const api = (code: string | undefined, message = "x", status = 400) =>
  new AuthApiError(message, status, code);

describe("authErrorMessage", () => {
  it.each([
    ["invalid_credentials", "Λάθος email ή κωδικός."],
    ["user_already_exists", "Υπάρχει ήδη λογαριασμός με αυτό το email."],
    ["email_exists", "Υπάρχει ήδη λογαριασμός με αυτό το email."],
    ["weak_password", "Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες."],
    ["email_address_invalid", "Το email δεν είναι έγκυρο."],
    ["over_request_rate_limit", "Πολλές προσπάθειες. Δοκίμασε ξανά σε λίγο."],
    ["over_email_send_rate_limit", "Πολλές προσπάθειες. Δοκίμασε ξανά σε λίγο."],
  ])("maps %s", (code, text) => {
    expect(authErrorMessage(api(code, "Some English message"))).toBe(text);
  });

  it("maps the SDK's weak-password error class by its code", () => {
    const error = new AuthWeakPasswordError("Password should be at least 6 characters.", 422, []);
    expect(authErrorMessage(error)).toBe("Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.");
  });

  it("validation_failed is about the email only when its message says so", () => {
    expect(
      authErrorMessage(
        api("validation_failed", "Unable to validate email address: invalid format"),
      ),
    ).toBe("Το email δεν είναι έγκυρο.");
    expect(authErrorMessage(api("validation_failed", "Password is required"))).toBe(
      AUTH_ERROR_FALLBACK,
    );
  });

  it("maps a failed fetch (AuthRetryableFetchError, status 0) to the offline text", () => {
    expect(authErrorMessage(new AuthRetryableFetchError("Network request failed", 0))).toBe(
      "Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.",
    );
    expect(authErrorMessage({ status: 0, message: "fetch failed" })).toBe(
      "Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.",
    );
  });

  it("a retryable error with no status is offline too", () => {
    expect(authErrorMessage({ name: "AuthRetryableFetchError" })).toBe(
      "Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.",
    );
  });

  it("a server 5xx is not the phone being offline", () => {
    expect(authErrorMessage(new AuthRetryableFetchError("Service unavailable", 503))).toBe(
      AUTH_ERROR_FALLBACK,
    );
  });

  it("falls back for an unknown code, a missing code and an unknown error", () => {
    expect(authErrorMessage(api("some_future_code"))).toBe(AUTH_ERROR_FALLBACK);
    expect(authErrorMessage(api(undefined))).toBe(AUTH_ERROR_FALLBACK);
    expect(authErrorMessage(new AuthUnknownError("boom", new Error("boom")))).toBe(
      AUTH_ERROR_FALLBACK,
    );
    expect(authErrorMessage({})).toBe(AUTH_ERROR_FALLBACK);
    expect(authErrorMessage(null)).toBe(AUTH_ERROR_FALLBACK);
    expect(authErrorMessage(undefined)).toBe(AUTH_ERROR_FALLBACK);
  });

  it("never returns the raw message", () => {
    const raw = "Invalid login credentials";
    expect(authErrorMessage(api("invalid_credentials", raw))).not.toContain(raw);
    expect(authErrorMessage(api("some_future_code", raw))).not.toContain(raw);
  });
});
