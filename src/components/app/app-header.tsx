import { headers } from "next/headers";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { readSession } from "@/modules/auth/session";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

/** The signed-in app's header: logo and the account menu. Used by the dashboard and roadmap pages. */
export function AppHeader() {
  return (
    <header className="flex items-center justify-between gap-4 pt-6 sm:pt-8">
      <Logo height={28} collapse />
      <Suspense fallback={<div className="size-12" aria-hidden="true" />}>
        <HeaderAccount />
      </Suspense>
    </header>
  );
}

async function HeaderAccount() {
  const session = await readSession(new Headers(await headers()));
  if (!session) return null;
  return (
    <AccountMenu
      name={session.user.name}
      email={session.user.email}
      image={session.user.image ?? null}
      onboarded={session.user.onboardingStep >= ONBOARDING_COMPLETE}
    />
  );
}
