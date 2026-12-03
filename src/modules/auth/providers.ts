import "server-only";

/**
 * Whether the Google button should show. Mirrors the check in src/lib/auth.ts
 * (both keys set) without validating the rest of the server env.
 */
export function isGoogleSignInEnabled() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
