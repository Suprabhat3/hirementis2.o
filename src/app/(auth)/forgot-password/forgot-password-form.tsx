"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { FormNotice, PasswordField, SubmitButton, TextField } from "@/components/auth/fields";
import { authClient } from "@/lib/auth-client";
import {
  PASSWORD_MIN_LENGTH,
  authErrorMessage,
  authHref,
  safeNext,
  validateEmail,
  validateNewPassword,
} from "@/modules/auth/client-helpers";

/**
 * Password reset by email code, in two steps on one page:
 * 1. request a code (/email-otp/request-password-reset);
 * 2. enter the code and a new password (/email-otp/reset-password).
 * Step 1 always reports success so the page never reveals which emails exist.
 */
export function ForgotPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));

  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // "Use a different one" swaps the form out from under the focused button.
  const focusEmailNext = useRef(false);

  useEffect(() => {
    if (step === "request" && focusEmailNext.current) {
      focusEmailNext.current = false;
      formRef.current?.querySelector<HTMLInputElement>('[name="email"]')?.focus();
    }
  }, [step]);

  function focusField(name: "email" | "code" | "password") {
    formRef.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
  }

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    const bad = validateEmail(address);
    setEmailError(bad);
    setFormError(null);
    if (bad) {
      focusField("email");
      return;
    }

    setPending(true);
    const { error } = await authClient.emailOtp.requestPasswordReset({ email: address });
    setPending(false);
    if (error) {
      setFormError(authErrorMessage(error));
      return;
    }
    setEmail(address);
    setStep("reset");
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const otp = String(data.get("code") ?? "").replace(/\D/g, "");
    const password = String(data.get("password") ?? "");
    const badCode = otp.length === 6 ? null : "Enter all 6 digits from the email.";
    const badPassword = validateNewPassword(password);
    setCodeError(badCode);
    setPasswordError(badPassword);
    setFormError(null);
    const firstInvalid = badCode ? "code" : badPassword ? "password" : null;
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }

    setPending(true);
    const { error } = await authClient.emailOtp.resetPassword({ email, otp, password });
    if (error) {
      setPending(false);
      if (error.code === "INVALID_OTP" || error.code === "OTP_EXPIRED" || error.code === "TOO_MANY_ATTEMPTS") {
        setCodeError(authErrorMessage(error));
        focusField("code");
      } else {
        setFormError(authErrorMessage(error));
      }
      return;
    }
    router.push(authHref("/sign-in", { email, reset: "1", next }));
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Always mounted, so the switch to the code step is announced. */}
      <p role="status" className="sr-only">
        {step === "reset" ? `Code sent. Check ${email} for a 6-digit code.` : ""}
      </p>
      {step === "request" ? (
        <>
          <form ref={formRef} key="request" onSubmit={requestCode} noValidate className="flex flex-col gap-5">
            {formError ? <FormNotice tone="error">{formError}</FormNotice> : null}
            <TextField
              id="email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              inputMode="email"
              spellCheck={false}
              placeholder="name@example.com"
              aria-required="true"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={emailError}
            />
            <SubmitButton pending={pending} pendingLabel="Sending the code…">
              Send reset code
            </SubmitButton>
          </form>
          <p className="text-ui text-ink-2">
            Remembered it?{" "}
            <Link className="quiet-link" href={authHref("/sign-in", { email: email.trim() || null, next })}>
              Back to sign in
            </Link>
          </p>
        </>
      ) : (
        <>
          <form ref={formRef} key="reset" onSubmit={resetPassword} noValidate className="flex flex-col gap-5">
            <FormNotice tone="success" announce={false}>
              If an account uses <strong className="font-semibold break-all">{email}</strong>, we sent it a 6-digit
              code. It works for 5 minutes.
            </FormNotice>
            {formError ? <FormNotice tone="error">{formError}</FormNotice> : null}
            <TextField
              id="code"
              name="code"
              label="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              autoFocus
              aria-required="true"
              error={codeError}
              className="text-center text-figure font-bold tracking-[0.35em] tabular-nums"
            />
            <PasswordField
              id="password"
              name="password"
              label="New password"
              autoComplete="new-password"
              aria-required="true"
              minLength={PASSWORD_MIN_LENGTH}
              hint={`At least ${PASSWORD_MIN_LENGTH} characters. This signs you out on other devices.`}
              error={passwordError}
            />
            <SubmitButton pending={pending} pendingLabel="Saving your password…">
              Set new password
            </SubmitButton>
          </form>
          <p className="text-ui text-ink-2">
            Wrong email?{" "}
            <button
              type="button"
              className="quiet-link cursor-pointer underline"
              onClick={() => {
                focusEmailNext.current = true;
                setStep("request");
                setCodeError(null);
                setPasswordError(null);
                setFormError(null);
              }}
            >
              Use a different one
            </button>
          </p>
        </>
      )}
    </div>
  );
}
