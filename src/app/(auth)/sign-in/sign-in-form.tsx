"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { FormNotice, PasswordField, SubmitButton, TextField } from "@/components/auth/fields";
import { GoogleButton, OrDivider } from "@/components/auth/google-button";
import { authClient } from "@/lib/auth-client";
import {
  DEFAULT_AFTER_AUTH,
  authErrorMessage,
  authHref,
  oauthErrorMessage,
  safeNext,
  validateEmail,
} from "@/modules/auth/client-helpers";
import { useRedirectIfSignedIn } from "@/modules/auth/use-redirect-if-signed-in";

type Errors = Partial<Record<"email" | "password", string>>;

/**
 * Email + password sign-in. An unverified email gets a fresh code and is sent
 * to /verify-email; everyone else goes to `next` (or the dashboard).
 */
export function SignInForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = safeNext(params.get("next"));
  const next = rawNext ?? DEFAULT_AFTER_AUTH;

  const confirmation = params.get("verified")
    ? "Email verified. Sign in to start building your path."
    : params.get("reset")
      ? "Password updated. Sign in with your new password."
      : null;

  const [email, setEmail] = useState(params.get("email") ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(oauthErrorMessage(params.get("error")));
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const redirecting = useRedirectIfSignedIn(next);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");

    const found: Errors = {
      email: validateEmail(address) ?? undefined,
      password: password ? undefined : "Enter your password.",
    };
    setErrors(found);
    setFormError(null);
    const firstInvalid = (["email", "password"] as const).find((key) => found[key]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setPending(true);
    const { error } = await authClient.signIn.email({ email: address, password });
    if (!error) {
      router.push(next);
      router.refresh();
      return;
    }

    if (error.code === "EMAIL_NOT_VERIFIED") {
      // Sign-in does not send a code itself (sendOnSignIn is off), so ask for one.
      await authClient.emailOtp.sendVerificationOtp({ email: address, type: "email-verification" });
      router.push(authHref("/verify-email", { email: address, next: rawNext, resent: "1" }));
      return;
    }

    setPending(false);
    setFormError(authErrorMessage(error));
  }

  if (redirecting) {
    return <FormNotice tone="success">You’re already signed in. Taking you on…</FormNotice>;
  }

  return (
    <div className="flex flex-col gap-6">
      {confirmation ? <FormNotice tone="success">{confirmation}</FormNotice> : null}

      {googleEnabled ? (
        <>
          <GoogleButton next={next} />
          <OrDivider />
        </>
      ) : null}

      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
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
          error={errors.email}
        />
        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="current-password"
          aria-required="true"
          autoFocus={Boolean(confirmation && email)}
          error={errors.password}
          labelAside={
            <Link
              className="quiet-link -my-3 inline-flex min-h-11 items-center text-sm"
              href={authHref("/forgot-password", { email: email.trim() || null, next: rawNext })}
            >
              Forgot password?
            </Link>
          }
        />
        <SubmitButton pending={pending} pendingLabel="Signing you in…">
          Sign in
        </SubmitButton>
      </form>

      <p className="text-ui text-ink-2">
        New to HireMentis?{" "}
        <Link className="quiet-link" href={authHref("/sign-up", { next: rawNext })}>
          Create an account
        </Link>
      </p>
    </div>
  );
}
