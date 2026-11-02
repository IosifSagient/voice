// What the Auth screen shows for a failed sign-in or sign-up: Greek, in the
// informal singular, never the service's own English message.
//
// The input is a minimal structural type, not an import from supabase-js: an
// `AuthError` fits it, and the helper stays pure and free of the SDK. Codes are
// the ones in auth-js's `ErrorCode` (src/lib/error-codes.ts); the network case
// is `AuthRetryableFetchError` with status 0 (src/lib/fetch.ts).
export type AuthErrorLike = {
  code?: string | null;
  name?: string;
  status?: number | null;
  message?: string;
};

export const AUTH_ERROR_FALLBACK = "Κάτι πήγε στραβά, δοκίμασε ξανά.";
const INVALID_CREDENTIALS = "Λάθος email ή κωδικός.";
const ALREADY_EXISTS = "Υπάρχει ήδη λογαριασμός με αυτό το email.";
const WEAK_PASSWORD = "Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.";
const INVALID_EMAIL = "Το email δεν είναι έγκυρο.";
const RATE_LIMIT = "Πολλές προσπάθειες. Δοκίμασε ξανά σε λίγο.";
const OFFLINE = "Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.";

// fetch itself failed (status 0). A retryable error with a 5xx status is the
// server answering badly, not the phone being offline, so it falls through.
function isNetworkFailure(error: AuthErrorLike): boolean {
  if (error.status === 0) return true;
  return error.name === "AuthRetryableFetchError" && error.status == null;
}

// `validation_failed` is a catch-all in GoTrue; it is about the email only when
// its message says so.
function isAboutEmail(error: AuthErrorLike): boolean {
  return /email/i.test(error.message ?? "");
}

export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return AUTH_ERROR_FALLBACK;
  if (isNetworkFailure(error)) return OFFLINE;

  switch (error.code) {
    case "invalid_credentials":
      return INVALID_CREDENTIALS;
    case "user_already_exists":
    case "email_exists":
      return ALREADY_EXISTS;
    case "weak_password":
      return WEAK_PASSWORD;
    case "email_address_invalid":
      return INVALID_EMAIL;
    case "validation_failed":
      return isAboutEmail(error) ? INVALID_EMAIL : AUTH_ERROR_FALLBACK;
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return RATE_LIMIT;
    default:
      return AUTH_ERROR_FALLBACK;
  }
}
