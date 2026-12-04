import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import { Icon } from "@/components/ui/icon";
import { loadOnboardingStep } from "@/modules/onboarding/queries";

export const metadata: Metadata = { title: "Profile saved" };

/** The end of onboarding: the profile is saved, and Create my roadmap is the next step. */
export default function DonePage() {
  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col items-center text-center">
      <Illustration name="onboarding-finish" className="max-w-[640px]" />
      <h1 className="mt-8 text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
        Your profile is saved
      </h1>
      <Suspense fallback={<p className="mt-3 h-14 w-full max-w-[52ch]" aria-hidden="true" />}>
        <NextUp />
      </Suspense>
      <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row-reverse">
        <Link href="/roadmap/new" className="btn btn-pine">
          Create my roadmap
          <Icon icon={ArrowRight02Icon} aria-hidden="true" />
        </Link>
        <Link href="/dashboard" className="quiet-link inline-flex min-h-11 items-center">
          Go to your dashboard
        </Link>
      </div>
    </div>
  );
}

async function NextUp() {
  const user = await loadOnboardingStep("done");
  const role = user.profile?.targetRoleText;
  return (
    <p className="mt-3 max-w-[52ch] text-[17px] text-ink-2">
      Next, confirm what you’re preparing for
      {role ? (
        <>
          {" "}
          (<strong className="font-semibold text-ink">{role}</strong>)
        </>
      ) : null}{" "}
      and how much time you have. We plan your roadmap from that and this profile, skipping what you already know.
    </p>
  );
}
