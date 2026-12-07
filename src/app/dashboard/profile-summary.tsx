import type { ReactNode } from "react";
import Link from "next/link";
import {
  Add01Icon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  Briefcase01Icon,
  Certificate01Icon,
  Mortarboard02Icon,
  PencilEdit02Icon,
  Rocket01Icon,
  Route01Icon,
  SparklesIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import { targetDateText, weeklyHoursText } from "@/components/roadmap/labels";
import { Icon } from "@/components/ui/icon";
import { dateToText, formatMonthYear, monthYearFromText } from "@/modules/onboarding/month-year";
import type { ActiveGoal } from "@/modules/goals/queries";
import type { ProfileSummary } from "@/modules/profile/queries";
import type { loadRoadmapSummary } from "@/modules/roadmap/queries";

type RoadmapSummary = Awaited<ReturnType<typeof loadRoadmapSummary>>;

/*
 * The dashboard's profile summary: what onboarding saved, so people can see
 * it's there. Left, a clay "Aiming for" card and the roadmap's path stone; right,
 * the profile itself as one paper sheet (long text), with flat edit links.
 * Editing reuses the onboarding steps, which return here when saved.
 */

const STATUS_LABELS: Record<string, string> = {
  student: "Student",
  working: "Working",
  switching: "Switching careers",
};

const LINK_LABELS = { github: "GitHub", linkedin: "LinkedIn", portfolio: "Portfolio", other: "Website" } as const;

const REVIEW = "/onboarding/review";

const monthYear = (date: Date | null) => formatMonthYear(monthYearFromText(dateToText(date)));

function dateRange(start: Date | null, end: Date | null, current = false) {
  const from = monthYear(start);
  const to = current ? "Present" : monthYear(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

function years(value: number | null | undefined) {
  if (value == null) return null;
  const rounded = Math.round(value * 10) / 10;
  return `${rounded} ${rounded === 1 ? "year" : "years"}`;
}

/** A flat pine-ink text link on paper or clay. 44px tall for touch. */
function EditLink({ href, icon = PencilEdit02Icon, children }: { href: string; icon?: typeof Add01Icon; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="-mx-3 inline-flex min-h-11 items-center gap-2 rounded-chip px-3 text-[15px] font-semibold text-pine-ink transition-colors hover:bg-mint-wash"
    >
      <Icon icon={icon} size={18} aria-hidden="true" />
      {children}
    </Link>
  );
}

export function ProfileSummaryView({
  user,
  goal,
  roadmap,
  credits,
}: {
  user: ProfileSummary;
  goal: ActiveGoal | null;
  roadmap: RoadmapSummary;
  credits: string;
}) {
  const profile = user.profile;
  const role = goal?.targetRole ?? profile?.targetRoleText?.trim();

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col gap-6 lg:sticky lg:top-8">
        <AimingFor user={user} role={role} goal={goal} />
        <div className="flex flex-col gap-3">
          <PathStone role={role} goal={goal} roadmap={roadmap} />
          <p className="px-1 text-[14px] text-ink-2 tabular-nums">
            <span className="font-semibold text-ink">Credits:</span> {credits}
          </p>
        </div>
      </div>
      <ProfileSheet user={user} />
    </div>
  );
}

function AimingFor({ user, role, goal }: { user: ProfileSummary; role: string | undefined; goal: ActiveGoal | null }) {
  const profile = user.profile;
  const facts = [
    ...(goal
      ? [
          { term: "Target date", value: targetDateText(goal.targetDate) ?? "No date set" },
          { term: "Each week", value: goal.hoursPerWeek ? weeklyHoursText(goal.hoursPerWeek) : null },
        ]
      : []),
    { term: "Right now", value: profile?.currentStatus ? STATUS_LABELS[profile.currentStatus] : null },
    { term: "Based in", value: profile?.location },
    { term: "Experience", value: years(profile?.yearsExperience) },
  ];

  return (
    <section aria-labelledby="aiming-title" className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-7 forced-colors:border forced-colors:border-[CanvasText]">
      <h2 id="aiming-title" className="field-label">
        {goal?.type === "JOB_DESCRIPTION" ? "Aiming for, from a job description" : "Aiming for"}
      </h2>
      {role ? (
        <p className="mt-1.5 text-[clamp(1.5rem,2.4vw,1.875rem)] leading-[1.1] font-bold tracking-[-0.02em] break-words text-ink">{role}</p>
      ) : (
        <p className="mt-1.5 text-[17px] text-ink-2">No role chosen yet. Your path needs one to lead somewhere.</p>
      )}

      <dl className="mt-6 flex flex-col">
        {facts.map((fact) => (
          <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
            <dt className="text-[15px] text-ink-2">{fact.term}</dt>
            <dd className={`text-right text-[15px] font-semibold break-words ${fact.value ? "text-ink" : "font-normal text-ink-3"}`}>
              {fact.value || "Not added"}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 border-t border-line pt-3">
        {goal ? (
          // With a roadmap planned, the form starts a new goal instead of editing this one.
          <EditLink href="/roadmap/new">{goal.hasRoadmap ? "Set a new goal" : "Edit goal"}</EditLink>
        ) : (
          <EditLink href="/onboarding/about">{role ? "Change role or details" : "Choose a role"}</EditLink>
        )}
      </div>
    </section>
  );
}

/**
 * The roadmap's place on the board, on dark stage clay. It follows the
 * roadmap through its life: no goal yet (start here), goal saved (continue to
 * the quick check), planning, ready, or failed (credit back, try again).
 */
function PathStone({ role, goal, roadmap }: { role: string | undefined; goal: ActiveGoal | null; roadmap: RoadmapSummary }) {
  const active = roadmap?.status === "ACTIVE" || roadmap?.status === "COMPLETED";
  return (
    <section
      aria-labelledby="path-title"
      className="on-dark rounded-tile bg-pine-deep p-6 text-on-dark shadow-clay-dark forced-colors:border forced-colors:border-[CanvasText]"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-well bg-pine-key text-mint shadow-[var(--clay-dark-key)]">
          <Icon icon={goal ? Target02Icon : Route01Icon} size={18} aria-hidden="true" />
        </span>
        <h2 id="path-title" className="text-[18px] leading-tight font-bold break-words">
          {active && roadmap ? roadmap.title : role ? `Your roadmap to ${role}` : "Your roadmap"}
        </h2>
      </div>
      <PathStoneBody goal={goal} roadmap={roadmap} />
    </section>
  );
}

function StoneLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="btn btn-clay mt-5 w-full">
      {children}
      <Icon icon={ArrowRight02Icon} aria-hidden="true" />
    </Link>
  );
}

function StoneText({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[15px] leading-relaxed text-on-dark-muted">{children}</p>;
}

function PathStoneBody({ goal, roadmap }: { goal: ActiveGoal | null; roadmap: RoadmapSummary }) {
  if (!goal) {
    return (
      <>
        <StoneText>
          Tell us what you’re preparing for and how much time you have. We plan the steps from there, starting where you are.
        </StoneText>
        <StoneLink href="/roadmap/new">Create my roadmap</StoneLink>
      </>
    );
  }

  switch (roadmap?.status) {
    case "PLANNING":
      return (
        <>
          <StoneText>We’re planning your roadmap now. It usually takes under a minute.</StoneText>
          <StoneLink href="/roadmap">Building your roadmap</StoneLink>
        </>
      );
    case "FAILED":
      return (
        <>
          <StoneText>We couldn’t plan your roadmap this time. Your roadmap credit was given back, so you can try again.</StoneText>
          <StoneLink href="/roadmap/new/check">Try again</StoneLink>
        </>
      );
    case "ACTIVE":
    case "COMPLETED":
      return (
        <>
          <Readiness value={roadmap.readiness} fromInterviews={roadmap.readinessFromInterviews} />
          <p className="mt-4 text-[15px] text-on-dark-muted tabular-nums">
            {roadmap.itemCount} {roadmap.itemCount === 1 ? "module" : "modules"}
            {roadmap.currentPhase ? ` · now in ${roadmap.currentPhase}` : ""}
            {roadmap.firstItems.length ? ". Next:" : ""}
          </p>
          {roadmap.firstItems.length ? (
            <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-[15px] leading-snug text-on-dark marker:text-on-dark-muted">
              {roadmap.firstItems.map((title, index) => (
                <li key={index}>{title}</li>
              ))}
            </ol>
          ) : null}
          <StoneLink href="/roadmap">Open my roadmap</StoneLink>
        </>
      );
    default:
      return (
        <>
          <StoneText>
            Your goal is saved. Next, a few quick questions, then we plan your roadmap from your goal and profile, skipping
            what you already know. Planning uses 1 roadmap credit.
          </StoneText>
          <StoneLink href="/roadmap/new/check">Continue</StoneLink>
        </>
      );
  }
}

/** Readiness on dark clay: a pressed track with a mint fill and the number in words. */
function Readiness({ value, fromInterviews }: { value: number; fromInterviews: boolean }) {
  const percent = Math.round(value * 100);
  return (
    <div className="mt-4 flex flex-col gap-2">
      <p className="flex items-baseline justify-between text-[15px] font-semibold text-on-dark tabular-nums">
        <span>Ready</span>
        <span>{percent}%</span>
      </p>
      <div
        role="progressbar"
        aria-label="Readiness for your goal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={fromInterviews ? `${percent}%, from your roadmap progress and interview scores` : `${percent}% of required modules done`}
        className="h-2.5 overflow-hidden rounded-full bg-pine-key shadow-[var(--clay-dark-key)]"
      >
        <div className="h-full rounded-full bg-mint" style={{ width: `${percent}%` }} />
      </div>
      {fromInterviews ? <p className="text-sm text-on-dark-muted">Includes your recent interview scores</p> : null}
    </div>
  );
}

function ProfileSheet({ user }: { user: ProfileSummary }) {
  const profile = user.profile;
  const links = Object.entries((profile?.links ?? {}) as Partial<Record<keyof typeof LINK_LABELS, string | null>>).filter(
    (entry): entry is [keyof typeof LINK_LABELS, string] => typeof entry[1] === "string" && /^https?:\/\//i.test(entry[1]),
  );
  const experiences = profile?.experiences ?? [];
  const educations = profile?.educations ?? [];
  const projects = profile?.projects ?? [];
  const certifications = profile?.certifications ?? [];
  const skills = profile?.skillNames ?? [];
  const nothingYet = !experiences.length && !educations.length && !projects.length && !certifications.length && !skills.length;

  return (
    <article aria-labelledby="profile-title" className="rounded-paper bg-paper p-6 shadow-paper sm:p-10 forced-colors:border forced-colors:border-[CanvasText]">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="profile-title" className="text-[clamp(1.5rem,2.6vw,2rem)] leading-[1.1] font-bold tracking-[-0.02em] break-words text-ink">
            {user.name}
          </h2>
          <p className={`mt-1 text-[17px] break-words ${profile?.headline ? "text-ink-2" : "text-ink-3"}`}>
            {profile?.headline || "No headline yet"}
          </p>
        </div>
        <EditLink href={REVIEW}>Edit profile</EditLink>
      </header>

      {profile?.summary ? <p className="mt-5 max-w-[68ch] text-[16px] leading-relaxed whitespace-pre-line text-ink">{profile.summary}</p> : null}

      {links.length ? (
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1" aria-label="Links">
          {links.map(([kind, url]) => (
            <li key={kind}>
              <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="quiet-link inline-flex min-h-11 items-center gap-1.5">
                {LINK_LABELS[kind]}
                <Icon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {nothingYet ? (
        <div className="mt-8 flex flex-col items-center gap-4 border-t border-line pt-8 text-center sm:flex-row sm:text-left">
          <Illustration name="empty-fill-by-hand" className="w-[140px] shrink-0" />
          <div>
            <h3 className="text-[18px] font-bold text-ink">Your experience, education and skills go here</h3>
            <p className="mt-1 max-w-[46ch] text-[15px] text-ink-2">
              Nothing is added yet. A few lines about your studies, projects or work give your path somewhere to start.
            </p>
            <div className="mt-2">
              <EditLink href={REVIEW} icon={Add01Icon}>
                Add to my profile
              </EditLink>
            </div>
          </div>
        </div>
      ) : (
        <>
          <Section id="experience" icon={Briefcase01Icon} title="Experience" count={experiences.length} empty="No experience added." addLabel="Add experience">
            {experiences.map((item) => (
              <Entry
                key={item.id}
                title={item.title}
                place={item.company}
                when={dateRange(item.startDate, item.endDate, item.current)}
                body={item.description}
                bullets={item.highlights}
              />
            ))}
          </Section>

          <Section id="education" icon={Mortarboard02Icon} title="Education" count={educations.length} empty="No education added." addLabel="Add education">
            {educations.map((item) => (
              <Entry
                key={item.id}
                title={[item.degree, item.field].filter(Boolean).join(", ") || item.institution}
                place={item.degree || item.field ? item.institution : null}
                when={dateRange(item.startDate, item.endDate)}
                body={item.grade ? `Grade: ${item.grade}` : null}
              />
            ))}
          </Section>

          <Section id="projects" icon={Rocket01Icon} title="Projects" count={projects.length} empty="No projects added." addLabel="Add a project">
            {projects.map((item) => (
              <Entry
                key={item.id}
                title={item.name}
                url={item.url}
                body={item.description}
                bullets={item.highlights}
                tags={item.techStack}
              />
            ))}
          </Section>

          <Section
            id="certifications"
            icon={Certificate01Icon}
            title="Certificates"
            count={certifications.length}
            empty="No certificates added."
            addLabel="Add a certificate"
          >
            {certifications.map((item) => (
              <Entry key={item.id} title={item.name} place={item.issuer} when={monthYear(item.issuedAt)} url={item.url} />
            ))}
          </Section>

          <Section id="skills" icon={SparklesIcon} title="Skills" count={skills.length} empty="No skills added." addLabel="Add skills" list={false}>
            {skills.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Skills">
                {skills.map((skill) => (
                  <li key={skill} className="rounded-chip border border-line bg-paper-tint px-3 py-1.5 text-[15px] font-medium text-ink">
                    {skill}
                  </li>
                ))}
              </ul>
            ) : null}
          </Section>
        </>
      )}
    </article>
  );
}

function Section({
  id,
  icon,
  title,
  count,
  empty,
  addLabel,
  list = true,
  children,
}: {
  id: string;
  icon: typeof Add01Icon;
  title: string;
  count: number;
  empty: string;
  addLabel: string;
  list?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="mt-8 border-t border-line pt-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id={`${id}-heading`} className="flex items-center gap-2.5 text-[20px] leading-tight font-bold tracking-[-0.01em] text-ink">
          <Icon icon={icon} size={20} className="text-ink-3" aria-hidden="true" />
          {title}
          {count ? <span className="text-[15px] font-semibold text-ink-3 tabular-nums">{count}</span> : null}
        </h3>
        {count ? null : (
          <EditLink href={`${REVIEW}#${id}-title`} icon={Add01Icon}>
            {addLabel}
          </EditLink>
        )}
      </div>
      {count ? (
        list ? <ul className="mt-2 flex flex-col">{children}</ul> : <div className="mt-4">{children}</div>
      ) : (
        <p className="mt-1 text-[15px] text-ink-3">{empty}</p>
      )}
    </section>
  );
}

function Entry({
  title,
  place,
  when,
  url,
  body,
  bullets,
  tags,
}: {
  title: string;
  place?: string | null;
  when?: string | null;
  url?: string | null;
  body?: string | null;
  bullets?: string[];
  tags?: string[];
}) {
  const safeUrl = url && /^https?:\/\//i.test(url) ? url : null;
  return (
    <li className="border-t border-line/70 py-4 first:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <p className="min-w-0 font-semibold break-words text-ink">
          {title}
          {place ? <span className="font-normal text-ink-2"> · {place}</span> : null}
        </p>
        {when ? <p className="shrink-0 text-[14px] text-ink-3 tabular-nums">{when}</p> : null}
      </div>
      {body ? <p className="mt-1.5 max-w-[68ch] text-[15px] leading-relaxed whitespace-pre-line text-ink-2">{body}</p> : null}
      {bullets?.length ? (
        <ul className="mt-2 flex max-w-[68ch] list-disc flex-col gap-1 pl-5 text-[15px] leading-relaxed text-ink-2 marker:text-ink-3">
          {bullets.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      ) : null}
      {tags?.length ? <p className="mt-2 text-[14px] text-ink-3">{tags.join(" · ")}</p> : null}
      {safeUrl ? (
        <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className="quiet-link mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px]">
          View
          <span className="sr-only"> {title}</span>
          <Icon icon={ArrowUpRight01Icon} size={16} aria-hidden="true" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : null}
    </li>
  );
}
