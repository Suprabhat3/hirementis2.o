"use client";

import { useState } from "react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/modules/auth/client-helpers";

/** Google's "G" mark. Brand guidelines require the original colours. */
function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/**
 * Secondary clay button that starts the Google OAuth round trip.
 * Failures come back to /sign-in with `?error=…` (see oauthErrorMessage).
 */
export function GoogleButton({ next, label = "Continue with Google" }: { next: string; label?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (pending) return;
    setPending(true);
    setError(null);
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: next,
      errorCallbackURL: "/sign-in",
    });
    // On success the browser is already navigating to Google.
    if (error) {
      setError(authErrorMessage(error));
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={start}
        aria-disabled={pending || undefined}
        aria-busy={pending || undefined}
        className="btn btn-clay min-h-14 w-full text-body"
      >
        {pending ? <Icon icon={Loading03Icon} className="motion-safe:animate-spin" aria-hidden="true" /> : <GoogleMark />}
        {label}
      </button>
      {error ? (
        <p role="alert" className="text-sm font-medium text-copper-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** "or" divider between Google and the email form. */
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-3" role="separator" aria-label="or">
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
      <span aria-hidden="true">or with email</span>
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
    </div>
  );
}
