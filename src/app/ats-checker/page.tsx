import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";

import { HEADLINE } from "@/components/app/headline";
import { SiteNav } from "@/components/marketing/site-nav";
import { PublicAtsChecker } from "@/components/resume/public-ats-checker";
import { readSession } from "@/modules/auth/session";

export const metadata: Metadata = {
  title: "Free ATS resume check",
  description: "Upload your resume as a PDF and see how applicant tracking software reads it: a score out of 100 and what to fix first. Free, no sign-in.",
};

/**
 * The public ATS checker (docs/RESUME_BUILDER_PLAN.md § 14.2), open to
 * everyone. The heading is static; the checker waits on the session only to
 * know whether to pitch sign-up or the visitor's own resume builder.
 */
export default function AtsCheckerPage() {
  return (
    <>
      <SiteNav />
      <main className="mx-auto w-full max-w-[1200px] px-4 pt-12 pb-24 sm:px-6 sm:pt-16">
        <header className="mb-10 max-w-[44rem] sm:mb-12">
          <h1 className={`${HEADLINE} font-display text-balance`}>See your resume the way ATS software does</h1>
          <p className="mt-4 max-w-[60ch] text-lede leading-relaxed text-ink-2">
            Upload your resume as a PDF. In about ten seconds you get a score out of 100, what the software couldn’t read, and what to fix first. Free, no sign-in.
          </p>
        </header>
        <Suspense fallback={<CheckerFallback />}>
          <Checker />
        </Suspense>
      </main>
    </>
  );
}

async function Checker() {
  const session = await readSession(new Headers(await headers()));
  return <PublicAtsChecker signedIn={Boolean(session?.user.emailVerified)} />;
}

function CheckerFallback() {
  return (
    <div aria-hidden="true" className="grid gap-x-12 gap-y-10 min-[980px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <div className="h-[420px] rounded-card bg-sunken" />
      <div className="h-[420px] rounded-paper bg-paper/60" />
    </div>
  );
}
