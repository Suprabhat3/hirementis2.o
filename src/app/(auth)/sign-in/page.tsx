import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, FormFallback } from "@/components/auth/auth-shell";
import { isGoogleSignInEnabled } from "@/modules/auth/providers";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthShell title="Welcome back" intro="Sign in to pick up your path where you left it.">
      <Suspense fallback={<FormFallback rows={2} />}>
        <SignInForm googleEnabled={isGoogleSignInEnabled()} />
      </Suspense>
    </AuthShell>
  );
}
