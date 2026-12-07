import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { GapMeter } from "@/components/feedback/gap-meter";
import { Icon } from "@/components/ui/icon";
import { IMPORTANCE_LABEL, READY_LEVEL, type SkillCoverage } from "@/modules/jobs/read";
import type { ActiveJob } from "@/modules/jobs/queries";

const STATUS: Record<SkillCoverage["status"], { word: string; tone: string }> = {
  ready: { word: "Ready", tone: "text-pine-ink" },
  building: { word: "Building", tone: "text-ink" },
  gap: { word: "Gap", tone: "text-copper-ink" },
  unknown: { word: "Not judged yet", tone: "text-ink-3" },
};

/**
 * How the user stands against their job description (IMPLEMENTATION_PLAN.md
 * § 5.11): readiness, must-haves ready, each skill's level against the bar,
 * and the way into a job-specific practice interview. Levels come from
 * UserSkill, which tasks and interview reports keep moving.
 */
export function JobFit({ job, interviewHref }: { job: ActiveJob; interviewHref: string | null }) {
  const { mustHaves, readiness } = job;
  const shown = [...job.coverage].sort((a, b) => order(a) - order(b));

  return (
    <section
      aria-labelledby="job-fit"
      className="rounded-card bg-raised p-6 shadow-clay-2 sm:p-7 forced-colors:border forced-colors:border-[CanvasText]"
    >
      <h2 id="job-fit" className="text-[18px] leading-tight font-bold text-ink">
        How you match this job
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-well bg-sunken px-4 py-3">
          <dt className="text-sm text-ink-2">Ready</dt>
          <dd className="mt-0.5 font-display text-[26px] leading-none font-bold text-ink tabular-nums">
            {readiness === null ? "–" : `${Math.round(readiness * 100)}%`}
          </dd>
        </div>
        <div className="rounded-well bg-sunken px-4 py-3">
          <dt className="text-sm text-ink-2">Must-haves ready</dt>
          <dd className="mt-0.5 font-display text-[26px] leading-none font-bold text-ink tabular-nums">
            {mustHaves.ready}
            <span className="text-[17px] font-semibold text-ink-2"> of {mustHaves.total}</span>
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[14px] leading-snug text-ink-2">
        {readiness === null
          ? "Readiness starts once your roadmap is ready."
          : job.interviews
            ? "Your roadmap progress, refined by your recent interview scores."
            : "Your roadmap progress so far. A practice interview refines it."}{" "}
        A skill is ready at level {READY_LEVEL} of 5.
      </p>

      <ul className="mt-4 flex flex-col">
        {shown.map((skill) => {
          const status = STATUS[skill.status];
          return (
            <li key={skill.name} className="flex flex-col gap-1.5 border-t border-line py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-[15px] font-semibold wrap-anywhere text-ink">
                  {skill.name}
                  <span className="ml-1.5 text-[13px] font-normal text-ink-3">{IMPORTANCE_LABEL[skill.importance]}</span>
                </p>
                <p className={`shrink-0 text-[14px] font-semibold tabular-nums ${status.tone}`}>
                  {status.word}
                  {skill.level !== null ? <span className="font-normal text-ink-2"> · {formatLevel(skill.level)}/5</span> : null}
                </p>
              </div>
              {skill.level !== null ? (
                <GapMeter fill={skill.level / 5} target={{ from: READY_LEVEL / 5, to: 1 }} good={skill.status === "ready"} />
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="mt-2 border-t border-line pt-4">
        {interviewHref ? (
          <Link href={interviewHref} className="btn btn-clay w-full justify-center">
            Practise for this job
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
        ) : null}
        <p className={`text-[14px] leading-snug text-ink-2 ${interviewHref ? "mt-2 text-center" : ""}`}>
          A mock interview written from this job description. It uses 1 interview credit.
        </p>
      </div>
    </section>
  );
}

/** Must-haves first, and within them the weakest first, so the next thing to work on leads. */
function order(skill: SkillCoverage) {
  const importance = skill.importance === "PREFERRED" ? 10 : 0;
  return importance + (skill.level === null ? 2.5 : skill.level);
}

const formatLevel = (level: number) => (Math.round(level * 10) / 10).toString();
