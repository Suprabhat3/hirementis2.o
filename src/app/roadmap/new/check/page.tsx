import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";

import { AppHeader } from "@/components/app/app-header";
import { FormFallback } from "@/components/auth/auth-shell";
import { targetDateText, weeklyHoursText } from "@/components/roadmap/labels";
import { Icon } from "@/components/ui/icon";
import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import { formatResetDate } from "@/modules/credits/format";
import { getCreditBalance, type CreditBalance } from "@/modules/credits/service";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";
import { loadQuickCheck } from "@/modules/roadmap/queries";
import type { QuickCheckView } from "@/modules/roadmap/types";

import { CheckForm } from "./check-form";

export const metadata: Metadata = { title: "Quick check", robots: { index: false } };

/**
 * The quick check (IMPLEMENTATION_PLAN.md § 5.4): a few questions written for
 * this user's gaps, then "Create my roadmap", which uses the roadmap credit.
 * Writing the questions can take a few seconds the first time, so the
 * fallback says so. If they can't be written, the button still works without
 * them. src/proxy.ts guards this route.
 */
export default function QuickCheckPage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <AppHeader />
      <main className="flex flex-1 flex-col pt-8 pb-20 sm:pt-10">
        <Link href="/dashboard" className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start text-[15px]">
          <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
          Back to dashboard
        </Link>
        <h1 className="mt-6 text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">Quick check</h1>
        <Suspense fallback={<PageFallback />}>
          <QuickCheck />
        </Suspense>
      </main>
    </div>
  );
}

function PageFallback() {
  return (
    <>
      <p role="status" className="mt-3 max-w-[60ch] text-[17px] text-ink-2">
        Writing a few questions for you. This takes a few seconds.
      </p>
      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-14">
        <FormFallback rows={4} />
        <div aria-hidden="true" className="h-64 rounded-card bg-sunken" />
      </div>
    </>
  );
}

async function QuickCheck() {
  const session = await readSession(new Headers(await headers()));
  if (!session) redirect("/sign-in?next=/roadmap/new/check");
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  const userId = session.user.id;

  const [check, balance, user] = await Promise.all([
    loadQuickCheck(userId),
    getCreditBalance(userId),
    getDatabase().user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
  ]);
  if (check.kind === "no-goal") redirect("/roadmap/new");
  if (check.kind === "has-roadmap") redirect("/roadmap");

  const nextCreditOn = balance.roadmaps.left === 0 ? formatResetDate(balance.window.end, user.timezone) : null;
  const ready = check.kind === "ready";

  return (
    <>
      <Intro check={check} />
      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-14">
        <CheckForm questions={ready ? check.questions : []} answers={ready ? check.answers : {}} nextCreditOn={nextCreditOn} />
        <aside className="flex flex-col gap-8 lg:sticky lg:top-8" aria-label="Your goal and credits">
          <GoalCard check={check} />
          <Credits balance={balance} timeZone={user.timezone} />
        </aside>
      </div>
    </>
  );
}

type Shown = Exclude<QuickCheckView, { kind: "no-goal" } | { kind: "has-roadmap" }>;

function Intro({ check }: { check: Shown }) {
  if (check.kind === "ready") {
    return (
      <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">
        A few quick questions so your roadmap starts at the right place. Skip any you’re unsure of.
      </p>
    );
  }
  return (
    <div className="mt-3 flex max-w-[60ch] flex-col gap-3">
      <p className="rounded-well bg-amber-wash px-4 py-3 text-[16px] leading-snug text-amber-ink">
        {check.kind === "rate-limited"
          ? "You’ve asked for new questions several times today, so we’ve paused them for 24 hours."
          : "We couldn’t write your quick questions right now."}
      </p>
      <p className="text-[17px] text-ink-2">
        You can still create your roadmap. It’s planned from your goal and your profile, just without the extra answers.
      </p>
    </div>
  );
}

function GoalCard({ check }: { check: Shown }) {
  const goal = check.kind === "ready" ? check.goal : null;
  const date = goal ? targetDateText(goal.targetDate) : null;
  const facts = goal
    ? [
        { term: "Each week", value: goal.hoursPerWeek ? weeklyHoursText(goal.hoursPerWeek) : "Not set" },
        { term: "Target date", value: date ?? "No date set" },
      ]
    : [];

  return (
    <section
      aria-labelledby="goal-title"
      className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-7 forced-colors:border forced-colors:border-[CanvasText]"
    >
      <h2 id="goal-title" className="field-label">
        Your goal
      </h2>
      <p className="mt-1.5 text-[clamp(1.375rem,2.2vw,1.625rem)] leading-[1.15] font-bold tracking-[-0.02em] break-words text-ink">
        {check.goal.targetRole}
      </p>
      {facts.length ? (
        <dl className="mt-5 flex flex-col">
          {facts.map((fact) => (
            <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
              <dt className="text-[15px] text-ink-2">{fact.term}</dt>
              <dd className="text-right text-[15px] font-semibold text-ink tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className={`border-t border-line pt-2 ${facts.length ? "mt-1" : "mt-5"}`}>
        <Link
          href="/roadmap/new"
          className="-mx-3 inline-flex min-h-11 items-center gap-2 rounded-chip px-3 text-[15px] font-semibold text-pine-ink transition-colors hover:bg-mint-wash"
        >
          <Icon icon={PencilEdit02Icon} size={18} aria-hidden="true" />
          Change goal
        </Link>
      </div>
    </section>
  );
}

function Credits({ balance, timeZone }: { balance: CreditBalance; timeZone: string }) {
  return (
    <section aria-labelledby="credits-title" className="px-1">
      <h2 id="credits-title" className="text-[18px] leading-tight font-bold text-ink">
        Your credits
      </h2>
      <p className="mt-1 text-[15px] text-ink-2">Creating your roadmap uses 1 roadmap credit.</p>
      <dl className="mt-4 flex flex-col">
        <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5">
          <dt className="text-[15px] text-ink-2">Roadmaps</dt>
          <dd className="text-right text-[15px] font-semibold text-ink tabular-nums">
            {balance.roadmaps.left} of {balance.roadmaps.limit} left
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-line py-2.5">
          <dt className="text-[15px] text-ink-2">Renews on</dt>
          <dd className="text-right text-[15px] font-semibold text-ink tabular-nums">{formatResetDate(balance.window.end, timeZone)}</dd>
        </div>
      </dl>
    </section>
  );
}
