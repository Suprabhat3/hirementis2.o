import type { Metadata } from "next";
import { Suspense } from "react";

import { Illustration } from "@/components/art/illustration";
import { StepFrame } from "@/components/onboarding/step-frame";
import { loadOnboardingStep, loadReviewStart, type ReviewSource } from "@/modules/onboarding/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Review your profile" };

const COPY: Record<ReviewSource, { title: string; intro: string }> = {
  resume: {
    title: "Check what we read",
    intro: "Here’s your profile, filled in from your resume. Fix anything we got wrong. Nothing is saved until you press Save.",
  },
  empty: {
    title: "Fill in your profile",
    intro: "Add what you’ve done so far. Every section is optional: add what you have now, the rest later.",
  },
  profile: {
    title: "Your profile",
    intro: "Edit anything that’s changed, then save. You’ll go back to your dashboard.",
  },
};

/** A new resume while editing replaces the saved profile, so say so before they save. */
const REPLACING = {
  title: "Check your new resume",
  intro: "We filled this in from the resume you just uploaded. Saving replaces your current profile, so check it first.",
};

export default function ReviewPage({ searchParams }: PageProps<"/onboarding/review">) {
  return (
    <Suspense fallback={<ReviewFallback />}>
      <ReviewLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function ReviewLoader({ searchParams }: { searchParams: PageProps<"/onboarding/review">["searchParams"] }) {
  const user = await loadOnboardingStep("review");
  const { upload } = await searchParams;
  const { source, data } = await loadReviewStart(user.id, user.onboardingStep, typeof upload === "string" ? upload : undefined);
  const editing = user.onboardingStep >= ONBOARDING_COMPLETE;
  const copy = editing && source === "resume" ? REPLACING : COPY[source];
  return (
    <StepFrame
      wide
      title={copy.title}
      intro={copy.intro}
      art={<Illustration name={source === "empty" ? "empty-fill-by-hand" : "onboarding-step-review"} />}
    >
      {/* Keyed by source, so arriving with a new resume resets the form instead of keeping the old sheet. */}
      <ReviewForm
        key={`${source}-${typeof upload === "string" ? upload : ""}`}
        initial={data}
        editing={editing}
        unsavedFromStart={editing && source === "resume"}
      />
    </StepFrame>
  );
}

function ReviewFallback() {
  return (
    <div className="mx-auto w-full max-w-[880px]" aria-hidden="true">
      <div className="h-12 w-80 max-w-full rounded-full bg-sunken" />
      <div className="mt-4 h-5 w-[28rem] max-w-full rounded-full bg-sunken" />
      <div className="mt-10 h-[560px] rounded-paper bg-paper shadow-paper" />
    </div>
  );
}
