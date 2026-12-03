import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPath } from "@/components/auth/auth-path";
import { AuthShell, FormFallback } from "@/components/auth/auth-shell";
import { isGoogleSignInEnabled } from "@/modules/auth/providers";

import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your account"
      intro="Free to start. We build your path from your resume, then you earn the interview."
      aside={<AuthPath current={0} />}
    >
      <Suspense fallback={<FormFallback rows={3} />}>
        <SignUpForm googleEnabled={isGoogleSignInEnabled()} />
      </Suspense>
    </AuthShell>
  );
}
