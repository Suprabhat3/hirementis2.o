import type { Metadata } from "next";
import { Suspense } from "react";

import { Illustration } from "@/components/art/illustration";
import { FormFallback } from "@/components/auth/auth-shell";
import { StepFrame } from "@/components/onboarding/step-frame";
import { loadOnboardingStep } from "@/modules/onboarding/queries";
import { CURRENT_STATUSES } from "@/modules/onboarding/schemas";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { AboutForm } from "./about-form";

export const metadata: Metadata = { title: "About you" };

export default function AboutPage({ searchParams }: PageProps<"/onboarding/about">) {
  return (
    <StepFrame
      title="First, a little about you"
      intro="This shapes your path. It takes under a minute."
      art={<Illustration name="onboarding-step-basics" />}
    >
      <Suspense fallback={<FormFallback rows={4} />}>
        <AboutLoader searchParams={searchParams} />
      </Suspense>
    </StepFrame>
  );
}

async function AboutLoader({ searchParams }: { searchParams: PageProps<"/onboarding/about">["searchParams"] }) {
  const user = await loadOnboardingStep("about");
  const { role } = await searchParams;
  const status = user.profile?.currentStatus;
  return (
    <AboutForm
      editing={user.onboardingStep >= ONBOARDING_COMPLETE}
      defaults={{
        name: user.name,
        location: user.profile?.location ?? "",
        currentStatus: CURRENT_STATUSES.find((value) => value === status) ?? null,
        targetRole: user.profile?.targetRoleText ?? (typeof role === "string" ? role.slice(0, 80) : ""),
      }}
    />
  );
}
