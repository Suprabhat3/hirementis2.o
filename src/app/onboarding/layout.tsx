import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";

import { Logo } from "@/components/brand/logo";
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";
import { Icon } from "@/components/ui/icon";
import { readSession } from "@/modules/auth/session";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

export const metadata: Metadata = {
  title: { template: "%s · Set up · HireMentis", default: "Set up" },
  robots: { index: false },
};

/**
 * Focused, full-screen frame for the onboarding wizard: logo, the step path,
 * and one step at a time on the sage ground. No app navigation competes with
 * the task. Once onboarding is done the same steps are used to edit the
 * profile, so then every step is open and "Back to dashboard" is the way out.
 * src/proxy.ts keeps it behind sign-in.
 */
export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col px-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 pt-6 sm:pt-8">
        <Suspense
          fallback={
            <>
              <Logo height={28} collapse />
              <OnboardingProgress />
            </>
          }
        >
          <HeaderNav />
        </Suspense>
      </header>
      <main className="flex-1 pt-12 pb-20 min-[980px]:pt-16">{children}</main>
    </div>
  );
}

/** Reads progress per request; the actions refresh this layout when it changes. */
async function HeaderNav() {
  const session = await readSession(new Headers(await headers()));
  const finished = session?.user.onboardingStep ?? 0;
  const editing = finished >= ONBOARDING_COMPLETE;

  return (
    <>
      <div className="flex items-center gap-x-6 gap-y-2">
        <Logo height={28} collapse />
        {editing ? (
          <Link href="/dashboard" className="quiet-link inline-flex min-h-11 items-center gap-1.5 text-[15px]">
            <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
            Back to dashboard
          </Link>
        ) : null}
      </div>
      <OnboardingProgress finished={finished} />
    </>
  );
}
