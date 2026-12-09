import type { ParsedJob } from "@/lib/ai/schemas/job";
import { IMPORTANCE_LABEL, SENIORITY_LABEL } from "@/modules/jobs/read";

const chip = {
  CORE: "bg-mint-wash text-pine-ink font-semibold",
  REQUIRED: "bg-sunken text-ink font-medium",
  PREFERRED: "bg-transparent text-ink-2 border border-line",
} as const;

/**
 * What we read from a pasted job description (IMPLEMENTATION_PLAN.md § 5.11):
 * the level, a short summary and the skills it asks for. Shown beside the
 * quick check so people can see what their roadmap will be built for.
 */
export function JobSummary({ job, className = "" }: { job: ParsedJob; className?: string }) {
  const groups = (["CORE", "REQUIRED", "PREFERRED"] as const)
    .map((importance) => ({ importance, skills: job.skills.filter((skill) => skill.importance === importance) }))
    .filter((group) => group.skills.length);

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      <div>
        <p className="text-meta font-semibold text-pine-ink">
          From your job description{job.seniority ? ` · ${SENIORITY_LABEL[job.seniority]}` : ""}
        </p>
        <p className="mt-1 text-ui leading-relaxed text-ink-2">{job.summary}</p>
      </div>
      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <div key={group.importance}>
            <h3 className="text-meta font-semibold text-ink">{IMPORTANCE_LABEL[group.importance]}</h3>
            <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={`${IMPORTANCE_LABEL[group.importance]} skills`}>
              {group.skills.map((skill) => (
                <li
                  key={skill.name}
                  className={`flex max-w-full flex-col rounded-chip px-2.5 py-1 text-meta wrap-anywhere forced-colors:border forced-colors:border-[CanvasText] ${chip[group.importance]}`}
                >
                  {skill.name}
                  {skill.detail ? <span className="text-label leading-snug font-normal text-ink-3">{skill.detail}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
