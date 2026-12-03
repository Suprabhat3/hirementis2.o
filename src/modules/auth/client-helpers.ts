/**
 * Browser-safe helpers shared by the auth pages. Nothing here touches secrets.
 */

/** Where people land after signing in when no `next` is given. */
export const DEFAULT_AFTER_AUTH = "/dashboard";

/**
 * Accept only same-origin relative paths for `next`, so a crafted link
 * (`?next=https://evil.example` or `?next=//evil.example`) cannot send a
 * user off-site after they sign in.
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return null;
  }
  return value;
}

/** Build an internal URL, dropping empty params. */
export function authHref(pathname: string, params: Record<string, string | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}

type AuthError = { code?: string; status?: number; message?: string } | null | undefined;

/**
 * Turn a better-auth error into copy that names the problem and the recovery
 * (DESIGN.md › Voice). Unknown errors get a calm generic line, never raw text.
 */
export function authErrorMessage(error: AuthError): string {
  if (!error) return "Something went wrong on our side. Try again in a moment.";
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";

  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don’t match. Check both, or reset your password.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account already uses this email. Sign in instead.";
    case "INVALID_EMAIL":
      return "Enter a valid email address, like name@example.com.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 12 characters for your password.";
    case "PASSWORD_TOO_LONG":
      return "That password is too long. Use 128 characters or fewer.";
    case "INVALID_OTP":
      return "That code doesn’t match. Check the latest email and try again.";
    case "OTP_EXPIRED":
      return "That code has expired. Send a new one and use it within 5 minutes.";
    case "TOO_MANY_ATTEMPTS":
      return "Too many wrong codes. Send a new one to try again.";
    default:
      return "Something went wrong on our side. Try again in a moment.";
  }
}

/** Errors better-auth puts in the URL after a failed Google round trip. */
export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code === "account_not_linked") {
    return "This email already has a password account that isn’t verified yet. Sign in with your password first to verify it.";
  }
  if (code.startsWith("state_") || code === "please_restart_the_process") {
    return "That Google sign-in expired or was already used. Continue with Google again.";
  }
  if (code === "access_denied") {
    return "Google sign-in was cancelled. Try again, or use your email and password.";
  }
  return "Google sign-in didn’t finish. Try again, or use your email and password.";
}

export const PASSWORD_MIN_LENGTH = 12;

export function validateEmail(email: string): string | null {
  if (!email) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address, like name@example.com.";
  return null;
}

export function validateNewPassword(password: string): string | null {
  if (!password) return "Create a password.";
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters. You have ${password.length}.`;
  }
  return null;
}
