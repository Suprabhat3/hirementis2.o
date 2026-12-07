import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert02Icon, ArrowLeft02Icon, ArrowRight02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";

import { AppHeader } from "@/components/app/app-header";
import { FormFallback } from "@/components/auth/auth-shell";
import { Icon } from "@/components/ui/icon";
import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import { formatResetDate } from "@/modules/credits/format";
import { getCreditBalance, type CreditBalance } from "@/modules/credits/service";
import { dateOnlyText, loadActiveGoal } from "@/modules/goals/queries";
import { HOURS_PER_WEEK, latestDateText, todayText } from "@/modules/goals/schemas";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { GoalForm } from "./goal-form";

export const metadata: Metadata = { title: "Create my roadmap", robots: { index: false } };

type Props = { searchParams: Promise<{ from?: string | string[] }> };

/**
 * Create my roadmap (IMPLEMENTATION_PLAN.md § 5.4): the goal, in the user's
 * own words, plus the time they have. Credits sit beside it so the cost is
 * never a surprise. Saving moves on to the quick check (/roadmap/new/check),
 * where the roadmap is created. ?from=job swaps the role for a pasted job
 * description (IMPLEMENTATION_PLAN.md § 5.11). src/proxy.ts guards this route.
 */
export default function CreateRoadmapPage({ searchParams }: Props) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 sm:px-6">
      <AppHeader />
      <main className="flex flex-1 flex-col pt-8 pb-20 sm:pt-10">
        <Link href="/dashboard" className="quiet-link inline-flex min-h-11 items-center gap-1.5 self-start text-[15px]">
          <Icon icon={ArrowLeft02Icon} size={18} aria-hidden="true" />
          Back to dashboard
        </Link>
        <h1 className="mt-6 text-[clamp(2rem,4vw,3rem)] leading-[1.02] font-bold tracking-[-0.03em] text-ink">
          Create my roadmap
        </h1>
        <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">
          Tell us what you’re preparing for and how much time you have. Your roadmap is planned from this and your profile,
          so it starts where you are, not at lesson one. Have a job post in mind? Paste it, and the roadmap is built for
          that job.
        </p>
        <Suspense fallback={<PageFallback />}>
          <CreateRoadmap searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

function PageFallback() {
  return (
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-14">
      <FormFallback rows={4} />
      <div aria-hidden="true" className="h-64 rounded-card bg-sunken" />
    </div>
  );
}

async function CreateRoadmap({ searchParams }: Props) {
  const { from } = await searchParams;
  const session = await readSession(new Headers(await headers()));
  if (!session) redirect("/sign-in?next=/roadmap/new");
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  const userId = session.user.id;

  const [goal, balance, user] = await Promise.all([
    loadActiveGoal(userId),
    getCreditBalance(userId),
    getDatabase().user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        timezone: true,
        profile: {
          select: {
            headline: true,
            targetRoleText: true,
            skillNames: true,
            _count: { select: { experiences: true, projects: true, educations: true } },
          },
        },
      },
    }),
  ]);

  // A goal that already has a roadmap is kept as it is; this form starts a new one.
  const editable = goal && !goal.hasRoadmap ? goal : null;
  const hours = HOURS_PER_WEEK.find((option) => option.value === editable?.hoursPerWeek)?.value ?? null;
  // Opens on the kind of goal being edited unless a tab was picked.
  const source = from === "job" || (from !== "role" && editable?.type === "JOB_DESCRIPTION") ? "job" : "role";
  const editingJob = editable?.type === "JOB_DESCRIPTION";

  return (
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-14">
      {goal?.planning ? (
        <StillPlanning />
      ) : (
        <div className="flex flex-col gap-8">
          {goal?.hasRoadmap ? (
            <NewGoalNotice
              targetRole={goal.targetRole}
              nextCreditOn={balance.roadmaps.left === 0 ? formatResetDate(balance.window.end, user.timezone) : null}
            />
          ) : null}
          <SourceSwitch source={source} />
          <GoalForm
            key={source}
            source={source}
            dateRange={{ min: todayText(), max: latestDateText() }}
            defaults={{
              // A JD goal's name comes from its post, so the role field starts from the profile instead.
              targetRole: (editingJob ? null : editable?.targetRole) ?? user.profile?.targetRoleText ?? "",
              rawText: editable?.jobDescription?.rawText ?? "",
              hoursPerWeek: hours,
              targetDate: dateOnlyText(editable?.targetDate ?? null),
              notes: editable?.notes ?? "",
            }}
          />
        </div>
      )}
      <aside className="flex flex-col gap-8 lg:sticky lg:top-8" aria-label="Credits and profile">
        <CreditsCard balance={balance} timeZone={user.timezone} />
        <ProfileBasis profile={user.profile} />
      </aside>
    </div>
  );
}

/**
 * Two ways to say what they're preparing for. They're links, not tabs: each
 * is its own form with its own action, and the choice survives a reload.
 */
function SourceSwitch({ source }: { source: "role" | "job" }) {
  const options = [
    { value: "role", label: "A role", detail: "In your own words", href: "/roadmap/new?from=role" },
    { value: "job", label: "A job description", detail: "Paste a job post", href: "/roadmap/new?from=job" },
  ] as const;
  return (
    <nav aria-label="What your roadmap is for" className="grid grid-cols-2 gap-1.5 rounded-tile bg-sunken p-1.5 shadow-clay-press">
      {options.map((option) => {
        const current = option.value === source;
        return (
          <Link
            key={option.value}
            href={option.href}
            replace
            scroll={false}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-14 flex-col justify-center rounded-[calc(var(--radius-tile)-4px)] px-4 py-2 transition-[background-color,box-shadow] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-pine forced-colors:border forced-colors:border-[CanvasText] ${
              current ? "bg-raised shadow-clay-1" : "hover:bg-raised/60"
            }`}
          >
            <span className={`text-[16px] font-bold ${current ? "text-ink" : "text-ink-2"}`}>{option.label}</span>
            <span className="text-[14px] leading-snug text-ink-3">{option.detail}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Switching goals while a roadmap is planned is refused (saveGoal), so the form isn't offered. */
function StillPlanning() {
  return (
    <section aria-labelledby="still-planning" className="flex flex-col items-start gap-4">
      <h2 id="still-planning" className="text-[20px] leading-tight font-bold text-ink">
        Your roadmap is still being planned
      </h2>
      <p className="max-w-[60ch] text-[16px] leading-relaxed text-ink-2">
        You can change your goal once it’s ready. Planning usually takes a minute or two.
      </p>
      <Link href="/roadmap" className="btn btn-pine">
        See my roadmap
        <Icon icon={ArrowRight02Icon} aria-hidden="true" />
      </Link>
    </section>
  );
}

/** Saving here starts a new goal; say what happens to the current roadmap before they do. */
function NewGoalNotice({ targetRole, nextCreditOn }: { targetRole: string; nextCreditOn: string | null }) {
  return (
    <div className="flex items-start gap-3 rounded-well bg-amber-wash px-4 py-3 text-[15px] leading-snug text-amber-ink">
      <Icon icon={Alert02Icon} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">Saving starts a new goal.</p>
        <p className="mt-1">
          You already have a roadmap for “{targetRole}”. After you save, your dashboard and roadmap page follow the new
          goal, and that roadmap is no longer shown. A roadmap for the new goal uses another roadmap credit
          {nextCreditOn ? `, and your next one arrives on ${nextCreditOn}` : ""}.
        </p>
      </div>
    </div>
  );
}

function CreditsCard({ balance, timeZone }: { balance: CreditBalance; timeZone: string }) {
  const resets = formatResetDate(balance.window.end, timeZone);
  const rows = [
    { term: "Roadmaps", count: balance.roadmaps },
    { term: "Mock interviews", count: balance.interviews },
  ];
  const outOfRoadmaps = balance.roadmaps.left === 0;

  return (
    <section
      aria-labelledby="credits-title"
      className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-7 forced-colors:border forced-colors:border-[CanvasText]"
    >
      <h2 id="credits-title" className="text-[18px] leading-tight font-bold text-ink">
        Your credits
      </h2>
      <p className="mt-1 text-[15px] text-ink-2">They renew every 30 days. Unused ones don’t carry over.</p>
      <dl className="mt-5 flex flex-col">
        {rows.map((row) => (
          <div key={row.term} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
            <dt className="text-[15px] text-ink-2">{row.term}</dt>
            <dd className="text-right text-[15px] font-semibold text-ink tabular-nums">
              {row.count.left} of {row.count.limit} left
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t border-line py-3">
          <dt className="text-[15px] text-ink-2">Renews on</dt>
          <dd className="text-right text-[15px] font-semibold text-ink tabular-nums">{resets}</dd>
        </div>
      </dl>
      {outOfRoadmaps ? (
        <p className="mt-2 rounded-well bg-amber-wash px-4 py-3 text-[15px] leading-snug text-amber-ink">
          You’ve used your roadmap credit for now. You’ll get another on {resets}. You can still save your goal and answer the quick questions today.
        </p>
      ) : (
        <p className="mt-2 text-[15px] leading-snug text-ink-2">
          Saving your goal and answering the quick questions are free. Creating the roadmap uses 1 roadmap credit, and so does rebuilding it later.
        </p>
      )}
    </section>
  );
}

type Basis = {
  headline: string | null;
  skillNames: string[];
  _count: { experiences: number; projects: number; educations: number };
} | null;

/** What planning will read, so people can see why their profile matters. */
function ProfileBasis({ profile }: { profile: Basis }) {
  const counts = profile?._count;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const facts = [
    { term: "Jobs and internships", value: counts ? plural(counts.experiences, "entry", "entries") : null, empty: !counts?.experiences },
    { term: "Projects", value: counts ? plural(counts.projects, "project", "projects") : null, empty: !counts?.projects },
    { term: "Education", value: counts ? plural(counts.educations, "entry", "entries") : null, empty: !counts?.educations },
    { term: "Skills", value: plural(profile?.skillNames.length ?? 0, "skill", "skills"), empty: !profile?.skillNames.length },
  ];
  const thin = facts.filter((fact) => fact.empty).length >= 2;

  return (
    <section aria-labelledby="basis-title" className="px-1">
      <h2 id="basis-title" className="text-[18px] leading-tight font-bold text-ink">
        Planned from your profile
      </h2>
      <p className="mt-1 text-[15px] text-ink-2">
        {profile?.headline ? <span className="font-semibold text-ink">{profile.headline}. </span> : null}
        {thin
          ? "Your profile is thin, so the roadmap will lean on your goal and a few quick questions. Adding more makes it sharper."
          : "Your roadmap skips what this shows you already know."}
      </p>
      <dl className="mt-4 flex flex-col">
        {facts.map((fact) => (
          <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5">
            <dt className="text-[15px] text-ink-2">{fact.term}</dt>
            <dd className={`text-right text-[15px] tabular-nums ${fact.empty ? "text-ink-3" : "font-semibold text-ink"}`}>
              {fact.empty ? "None yet" : fact.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 border-t border-line pt-2">
        <Link
          href="/onboarding/review"
          className="-mx-3 inline-flex min-h-11 items-center gap-2 rounded-chip px-3 text-[15px] font-semibold text-pine-ink transition-colors hover:bg-mint-wash"
        >
          <Icon icon={PencilEdit02Icon} size={18} aria-hidden="true" />
          Edit profile
        </Link>
      </div>
    </section>
  );
}
