import type { Metadata } from "next";
import { Suspense } from "react";

import { Illustration } from "@/components/art/illustration";
import { StepFrame } from "@/components/onboarding/step-frame";
import { loadOnboardingStep } from "@/modules/onboarding/queries";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";
import { isResumeImportAvailable } from "@/modules/resume/service";

import { ResumeImport } from "./resume-import";

export const metadata: Metadata = { title: "Your resume" };

export default function ResumePage() {
  return (
    <Suspense fallback={<ResumeFallback />}>
      <ResumeLoader />
    </Suspense>
  );
}

async function ResumeLoader() {
  const user = await loadOnboardingStep("resume");
  const editing = user.onboardingStep >= ONBOARDING_COMPLETE;
  return (
    <StepFrame
      title={editing ? "Update from a newer resume" : "Add your resume"}
      intro={
        editing
          ? "Upload your latest resume and we’ll refill your profile from it. You check everything before it replaces what’s saved."
          : "We’ll read it and fill in your profile for you. You check everything before it’s saved."
      }
      art={<Illustration name="onboarding-step-import" />}
    >
      <ResumeImport available={isResumeImportAvailable()} editing={editing} />
    </StepFrame>
  );
}

function ResumeFallback() {
  return (
    <div className="mx-auto w-full max-w-[520px] min-[980px]:max-w-none" aria-hidden="true">
      <div className="h-12 w-80 max-w-full rounded-full bg-sunken" />
      <div className="mt-4 h-5 w-[24rem] max-w-full rounded-full bg-sunken" />
      <div className="mt-10 h-[360px] rounded-card bg-sunken shadow-clay-press" />
    </div>
  );
}
