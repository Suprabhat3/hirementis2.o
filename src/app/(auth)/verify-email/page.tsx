import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPath } from "@/components/auth/auth-path";
import { AuthShell, FormFallback } from "@/components/auth/auth-shell";

import { VerifyEmailForm, VerifyEmailIntro } from "./verify-email-form";

export const metadata: Metadata = { title: "Verify your email" };

/**
 * Reached after sign-up, after a sign-in with an unverified email, or from
 * src/proxy.ts when a session's email is not verified yet.
 */
export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Check your email"
      intro={
        <Suspense fallback={<p>Enter the 6-digit code we emailed you to confirm it’s you.</p>}>
          <VerifyEmailIntro />
        </Suspense>
      }
      aside={<AuthPath current={1} />}
    >
      <Suspense fallback={<FormFallback rows={1} />}>
        <VerifyEmailForm />
      </Suspense>
    </AuthShell>
  );
}
