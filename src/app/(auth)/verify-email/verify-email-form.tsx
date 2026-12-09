"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { FormNotice, SubmitButton, TextField } from "@/components/auth/fields";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, authHref, safeNext, validateEmail } from "@/modules/auth/client-helpers";

const RESEND_COOLDOWN_SECONDS = 30;
const CODE_LENGTH = 6;

/**
 * Enter the 6-digit email code. The server has autoSignInAfterVerification
 * off, so a verified user continues to /sign-in with their email prefilled.
 */
export function VerifyEmailForm() {
  const router = useRouter();
  const params = useSearchParams();
  const knownEmail = params.get("email")?.trim().toLowerCase() || null;
  const next = safeNext(params.get("next"));
  const role = params.get("role");

  const [email, setEmail] = useState(knownEmail ?? "");
  const [code, setCode] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    params.get("resent") ? `We sent a new code to ${knownEmail ?? "your email"}.` : null,
  );
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(knownEmail ? RESEND_COOLDOWN_SECONDS : 0);
  // The countdown itself is not live (it would talk every second); this
  // always-mounted region speaks only when something changes for the user.
  const [resendStatus, setResendStatus] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => {
      setCooldown((s) => s - 1);
      if (cooldown === 1) setResendStatus("You can send a new code now.");
    }, 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function focusField(name: "email" | "code") {
    formRef.current?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.focus();
  }

  async function verify(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (pending) return;
    const address = email.trim().toLowerCase();
    // Read the live input so an auto-submit right after a paste sees the full code.
    const codeInput = formRef.current?.elements.namedItem("code") as HTMLInputElement | null;
    const otp = (codeInput?.value ?? code).replace(/\D/g, "").slice(0, CODE_LENGTH);
    const badEmail = validateEmail(address);
    const badCode = otp.length === CODE_LENGTH ? null : `Enter all ${CODE_LENGTH} digits from the email.`;
    setEmailError(badEmail);
    setCodeError(badCode);
    const firstInvalid = badEmail && !knownEmail ? "email" : badCode ? "code" : null;
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    if (badEmail) return;

    setPending(true);
    setNotice(null);
    const { error } = await authClient.emailOtp.verifyEmail({ email: address, otp });
    if (error) {
      setPending(false);
      setCodeError(authErrorMessage(error));
      focusField("code");
      return;
    }
    router.push(authHref("/sign-in", { email: address, verified: "1", next }));
  }

  async function resend() {
    const address = email.trim().toLowerCase();
    const badEmail = validateEmail(address);
    setEmailError(badEmail);
    if (badEmail) {
      if (!knownEmail) focusField("email");
      return;
    }

    setResending(true);
    setResendStatus("");
    setNotice(null);
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: address, type: "email-verification" });
    setResending(false);
    if (error) {
      setCodeError(authErrorMessage(error));
      return;
    }
    setCode("");
    setCodeError(null);
    setNotice(`We sent a new code to ${address}. It works for 5 minutes.`);
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setResendStatus("New code sent.");
  }

  function onCodeChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (codeError) setCodeError(null);
    // A pasted or autofilled full code submits itself.
    if (digits.length === CODE_LENGTH && email) {
      queueMicrotask(() => formRef.current?.requestSubmit());
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form ref={formRef} onSubmit={verify} noValidate className="flex flex-col gap-5">
        {notice ? (
          <FormNotice tone="success" announce={false}>
            {notice}
          </FormNotice>
        ) : null}
        {knownEmail ? null : (
          <TextField
            id="email"
            name="email"
            type="email"
            label="Email you signed up with"
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            placeholder="name@example.com"
            aria-required="true"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
          />
        )}
        <TextField
          id="code"
          name="code"
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          aria-required="true"
          error={codeError}
          hint="The code works for 5 minutes."
          autoFocus={Boolean(knownEmail)}
          className="text-center text-figure font-bold tracking-[0.35em] tabular-nums"
        />
        <SubmitButton pending={pending} pendingLabel="Checking the code…">
          Verify email
        </SubmitButton>
      </form>

      <div className="flex flex-col gap-2 text-ui text-ink-2">
        <p role="status" className="sr-only">
          {resendStatus}
        </p>
        <p>
          Didn’t get it? Check spam, or{" "}
          {cooldown > 0 ? (
            <span className="tabular-nums">send a new code in {cooldown}s</span>
          ) : (
            <button
              type="button"
              onClick={resend}
              disabled={resending}
              className="quiet-link cursor-pointer underline disabled:cursor-wait disabled:text-ink-3"
            >
              {resending ? "sending…" : "send a new code"}
            </button>
          )}
          .
        </p>
        <p>
          Wrong email?{" "}
          <Link className="quiet-link" href={authHref("/sign-up", { role, next })}>
            Start again
          </Link>
        </p>
      </div>
    </div>
  );
}

/** Intro line: names the address when we know it. */
export function VerifyEmailIntro() {
  const email = useSearchParams().get("email");
  return email ? (
    <p>
      We sent a 6-digit code to <strong className="font-semibold break-all text-ink">{email}</strong>. Enter it
      below to confirm it’s you.
    </p>
  ) : (
    <p>Enter the 6-digit code we emailed you to confirm it’s you.</p>
  );
}
