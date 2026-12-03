import { redirect } from "next/navigation";
import { Suspense } from "react";

import { FormFallback } from "@/components/auth/auth-shell";
import { loadOnboardingStep } from "@/modules/onboarding/queries";
import { pathForProgress } from "@/modules/onboarding/steps";

/** /onboarding sends people to the step they're on, keeping the hero's ?role=. */
export default function OnboardingIndex({ searchParams }: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<div className="max-w-[520px]"><FormFallback rows={3} /></div>}>
      <ResumeWhereLeft searchParams={searchParams} />
    </Suspense>
  );
}

async function ResumeWhereLeft({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }): Promise<never> {
  const user = await loadOnboardingStep("about");
  const { role } = await searchParams;
  const path = pathForProgress(user.onboardingStep);
  return redirect(user.onboardingStep === 0 && typeof role === "string" && role.trim() ? `${path}?role=${encodeURIComponent(role.trim().slice(0, 80))}` : path);
}
