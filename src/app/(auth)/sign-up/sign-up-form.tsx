"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { FormNotice, PasswordField, SubmitButton, TextField } from "@/components/auth/fields";
import { GoogleButton, OrDivider } from "@/components/auth/google-button";
import { authClient } from "@/lib/auth-client";
import {
  DEFAULT_AFTER_AUTH,
  PASSWORD_MIN_LENGTH,
  authErrorMessage,
  authHref,
  safeNext,
  validateEmail,
  validateNewPassword,
} from "@/modules/auth/client-helpers";
import { useRedirectIfSignedIn } from "@/modules/auth/use-redirect-if-signed-in";

type Errors = Partial<Record<"name" | "email" | "password", string>>;

/**
 * Email + password sign-up. better-auth sends a 6-digit code on sign-up
 * (emailOTP overrides email verification), so success goes to /verify-email.
 */
export function SignUpForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const role = params.get("role")?.trim().slice(0, 80) || null;
  const next =
    safeNext(params.get("next")) ?? (role ? authHref(DEFAULT_AFTER_AUTH, { role }) : DEFAULT_AFTER_AUTH);

  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<{ message: string; existing: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const redirecting = useRedirectIfSignedIn(next);
  const signInHref = authHref("/sign-in", { next });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");

    const found: Errors = {
      name: name ? undefined : "Enter your name so your reports can address you.",
      email: validateEmail(email) ?? undefined,
      password: validateNewPassword(password) ?? undefined,
    };
    setErrors(found);
    setFormError(null);
    const firstInvalid = (["name", "email", "password"] as const).find((key) => found[key]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setPending(true);
    const { error } = await authClient.signUp.email({ name, email, password });
    if (error) {
      setPending(false);
      setFormError({
        message: authErrorMessage(error),
        existing: error.code?.startsWith("USER_ALREADY_EXISTS") ?? false,
      });
      return;
    }
    router.push(authHref("/verify-email", { email, next, role }));
  }

  if (redirecting) {
    return <FormNotice tone="success">You’re already signed in. Taking you on…</FormNotice>;
  }

  return (
    <div className="flex flex-col gap-6">
      {googleEnabled ? (
        <>
          <GoogleButton next={next} label="Sign up with Google" />
          <OrDivider />
        </>
      ) : null}

      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {formError ? (
          <FormNotice tone="error">
            {formError.message}{" "}
            {formError.existing ? (
              <Link className="quiet-link text-copper-ink" href={signInHref}>
                Go to sign in
              </Link>
            ) : null}
          </FormNotice>
        ) : null}
        <TextField
          id="name"
          name="name"
          label="Your name"
          autoComplete="name"
          aria-required="true"
          placeholder="e.g. Priya Sharma"
          error={errors.name}
          maxLength={120}
        />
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
          error={errors.email}
        />
        <PasswordField
          id="password"
          name="password"
          label="Password"
          autoComplete="new-password"
          aria-required="true"
          minLength={PASSWORD_MIN_LENGTH}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short sentence works well.`}
          error={errors.password}
        />
        <SubmitButton pending={pending} pendingLabel="Creating your account…">
          Create account <Icon icon={ArrowRight02Icon} aria-hidden="true" />
        </SubmitButton>
      </form>

      <p className="text-ui text-ink-2">
        Already have an account?{" "}
        <Link className="quiet-link" href={signInHref}>
          Sign in
        </Link>
      </p>
    </div>
  );
}
