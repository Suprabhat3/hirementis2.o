"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { authClient } from "@/lib/auth-client";

/**
 * Send people who already have a session past the sign-in / sign-up forms.
 * Also covers a Google callback that ran twice: the first run signed them in,
 * the second bounced to /sign-in?error=state_mismatch, and this forwards them on.
 * Returns true while we are redirecting, so the form can stay hidden.
 */
export function useRedirectIfSignedIn(destination: string) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);

  useEffect(() => {
    if (signedIn) router.replace(destination);
  }, [signedIn, destination, router]);

  return signedIn;
}
