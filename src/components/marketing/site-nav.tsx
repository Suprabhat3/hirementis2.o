import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { AccountMenu } from "@/components/account/account-menu";
import { Logo } from "@/components/brand/logo";
import { Icon } from "@/components/ui/icon";
import { readSession } from "@/modules/auth/session";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

/**
 * Floating raised pill nav (DESIGN.md › Navigation › Marketing).
 * The CTA is secondary clay because the hero owns the one pine button.
 * Signed out: Sign in and Start free. Signed in: a way back into the app
 * (Dashboard, or Finish setting up) and the account avatar menu.
 * Section links (How it works, The interview, Reports) return when those
 * sections are built; until then the nav only links to pages that exist.
 */
export function SiteNav() {
  return (
    <header className="sticky top-4 z-10 mx-4 mt-4">
      <div className="mx-auto flex max-w-[1344px] items-center gap-3 rounded-full bg-raised py-2 pr-2 pl-5 shadow-clay-1 forced-colors:border forced-colors:border-[CanvasText] sm:gap-5">
        <span className="mr-auto">
          <Logo height={28} collapse />
        </span>
        {/* The session is per request; the rest of the page stays static. */}
        <Suspense fallback={<div className="h-12 w-[176px]" aria-hidden="true" />}>
          <NavActions />
        </Suspense>
      </div>
    </header>
  );
}

async function NavActions() {
  const session = await readSession(new Headers(await headers()));

  if (!session) {
    return (
      <>
        <nav aria-label="Account">
          <Link
            href="/sign-in"
            className="inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold text-ink-2 no-underline transition-colors hover:bg-ground hover:text-ink"
          >
            Sign in
          </Link>
        </nav>
        <Link href="/sign-up" className="btn btn-clay">
          Start free
        </Link>
      </>
    );
  }

  const onboarded = session.user.onboardingStep >= ONBOARDING_COMPLETE;
  return (
    <>
      <Link href={onboarded ? "/dashboard" : "/onboarding"} className="btn btn-clay">
        <span className="sm:hidden">{onboarded ? "Dashboard" : "Set up"}</span>
        <span className="hidden sm:inline">{onboarded ? "Go to dashboard" : "Finish setting up"}</span>
        <Icon icon={ArrowRight02Icon} size={18} aria-hidden="true" />
      </Link>
      <AccountMenu name={session.user.name} email={session.user.email} image={session.user.image ?? null} onboarded={onboarded} />
    </>
  );
}
