import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, FormFallback } from "@/components/auth/auth-shell";

import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      intro="We’ll email you a 6-digit code. Enter it here with a new password."
    >
      <Suspense fallback={<FormFallback rows={1} />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
