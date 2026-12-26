/** What the reader was trying to do when it went wrong. */
export type AuthTask = "sign-in" | "sign-up" | "link" | "google";
export type AuthFailure = {
  message: string;
  /** The field to fix. Without one, nothing the reader typed is wrong. */
  field?: "email" | "password";
};

const KNOWN: Record<string, AuthFailure> = {
  invalid_credentials: { field: "password", message: "That email and password do not match" },
  email_not_confirmed: { field: "email", message: "Confirm this email first. We sent you a link when you signed up" },
  email_exists: { field: "email", message: "This email already has an account. Sign in instead" },
  user_already_exists: { field: "email", message: "This email already has an account. Sign in instead" },
  email_address_invalid: { field: "email", message: "Check this email address" },
  email_address_not_authorized: { field: "email", message: "We can't send email to this address. Try another" },
  validation_failed: { field: "email", message: "Check this email address" },
  weak_password: { field: "password", message: "This password is too easy to guess. Try a longer one" },
  over_request_rate_limit: { message: "Too many tries. Wait a few minutes, then try again." },
  over_email_send_rate_limit: { message: "We can't send another email right now. Wait a few minutes, then try again." },
};
const FALLBACK: Record<AuthTask, string> = {
  "sign-in": "We couldn't sign you in. Try again.",
  "sign-up": "We couldn't create your account. Try again.",
  link: "We couldn't send the link. Try again.",
  google: "We couldn't sign you in with Google. Try again.",
};

/** Turns an error from the sign-in service into words that say what to do. */
export function authFailure(error: unknown, task: AuthTask): AuthFailure {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (name === "AuthRetryableFetchError") return { message: "We couldn't reach Cosmic Dolphin. Check your connection, then try again." };
  return (code && KNOWN[code]) || { message: FALLBACK[task] };
}

const LINK = {
  expired: "That link has expired or was already used. Sign in below, or ask for a new link.",
  refused: "That link was not accepted. Sign in below, or ask for a new link.",
  incomplete: "That link is incomplete. Open it again from the email, or ask for a new one.",
  offline: "We couldn't reach Cosmic Dolphin. Check your connection, then open the link again.",
};
/** Codes for a link that was good once. The service gives a used link the same code as an old one. */
const SPENT = new Set([
  "otp_expired", "flow_state_expired", "flow_state_not_found", "session_expired", "session_not_found",
  "refresh_token_already_used", "refresh_token_not_found",
]);

export type LinkProblem = keyof typeof LINK;

/** Why an email link did not sign the reader in. */
export function linkProblem(error: unknown): LinkProblem {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (name === "AuthRetryableFetchError") return "offline";
  if (name === "AuthSessionMissingError") return "incomplete";
  return code && SPENT.has(code) ? "expired" : "refused";
}

export const linkMessage = (problem: LinkProblem) => LINK[problem];
