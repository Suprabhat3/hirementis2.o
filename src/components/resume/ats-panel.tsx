"use client";

import { AlertCircleIcon, CheckmarkCircle02Icon, Location01Icon, MagicWand01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useId, useRef, useState } from "react";

import { HEADLINE } from "@/components/app/headline";
import { Illustration } from "@/components/art/illustration";
import { Icon } from "@/components/ui/icon";
import { atsScoreWord, type AtsAreaResult, type AtsLocation, type AtsProblem, type AtsReport, type JobOption, type UsageCount } from "@/modules/resumes/types";

import { FLAT_BUTTON, PanelShell, Spinner, UsageLine } from "./panel-parts";

const LIMIT_MESSAGE = "You’ve run today’s ATS checks. Try again tomorrow.";
const NO_JOB = "";

const STEPS = ["Making the PDF", "Reading it the way ATS software does", "Checking the layout and keywords", "Reviewing your writing"];

/**
 * The ATS check (docs/RESUME_BUILDER_PLAN.md § 7). The score is plain
 * numbers on paper, not a gauge: each area shows its points and every
 * problem names where it is and how to fix it.
 */
export function AtsPanel({
  report,
  stale,
  running,
  usage,
  jobOptions,
  defaultJobId,
  onRun,
  onLocate,
  onFixWithAi,
  onClose,
}: {
  report: AtsReport | null;
  stale: boolean;
  running: boolean;
  usage: UsageCount;
  jobOptions: JobOption[];
  defaultJobId: string | null;
  onRun: (jobDescriptionId: string | null) => void;
  onLocate: (at: AtsLocation) => void;
  onFixWithAi: (at: AtsLocation | null, prompt: string) => void;
  onClose: () => void;
}) {
  const [jobId, setJobId] = useState(report?.jobDescriptionId ?? defaultJobId ?? NO_JOB);
  const spent = usage.used >= usage.limit;
  const selectId = useId();
  const usageId = useId();
  const statusRef = useRef<HTMLParagraphElement>(null);

  // Announce the result once it arrives, from a region mounted empty.
  useEffect(() => {
    if (!statusRef.current) return;
    statusRef.current.textContent = running ? "Checking your resume." : report ? `ATS check done. Score ${report.score} out of 100, ${atsScoreWord(report.score)}.` : "";
  }, [running, report]);

  const runButton = (
    <button
      type="button"
      className="btn btn-clay"
      disabled={spent && !running}
      aria-busy={running || undefined}
      aria-disabled={running || undefined}
      aria-describedby={usageId}
      onClick={() => {
        if (!running) onRun(jobId || null);
      }}
    >
      {running ? <Spinner /> : null}
      {running ? "Checking…" : report ? "Check again" : "Run ATS check"}
    </button>
  );

  return (
    <PanelShell title="ATS check" intro="There’s no single official ATS score. This checks what ATS software and recruiters look for." onClose={onClose}>
      <p ref={statusRef} aria-live="polite" className="sr-only" />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 rounded-well bg-paper-tint p-4 ring-1 ring-line">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={selectId} className="field-label text-ink">
              Check keywords against
            </label>
            <select
              id={selectId}
              value={jobId}
              disabled={running}
              className="field-input min-h-12 cursor-pointer text-body"
              onChange={(event) => setJobId(event.target.value)}
            >
              <option value={NO_JOB}>No job description</option>
              {jobOptions.map((job) => (
                <option key={job.id} value={job.id} disabled={!job.ready}>
                  {job.fromGoal ? `Your goal: ${job.label}` : job.label}
                  {job.ready ? "" : " (still being read)"}
                </option>
              ))}
            </select>
            {!jobId ? <p className="text-meta text-ink-3">Without a job, the keyword points go to the writing review instead.</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {runButton}
            <UsageLine id={usageId} usage={usage} noun="ATS checks" limitMessage={LIMIT_MESSAGE} />
          </div>
        </div>

        {running ? (
          <RunningState />
        ) : report ? (
          <Report report={report} stale={stale} onLocate={onLocate} onFixWithAi={onFixWithAi} />
        ) : (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            <Illustration name="resume-ats" className="w-40" />
            <div>
              <p className="font-semibold text-ink">See how software reads your resume</p>
              <p className="mx-auto mt-1 max-w-[40ch] text-ui leading-relaxed text-ink-2">
                The check reads your PDF the way an ATS would, scores its layout, keywords and writing, and tells you how to fix each problem. It takes about 5–10 seconds.
              </p>
            </div>
          </div>
        )}
      </div>
    </PanelShell>
  );
}

/** A step list that moves along while the check runs, so the wait says what's happening. Shared with the public checker. */
export function RunningState({ steps = STEPS }: { steps?: readonly string[] }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((current) => Math.min(current + 1, steps.length - 1)), 2200);
    return () => window.clearInterval(timer);
  }, [steps.length]);
  return (
    <ol className="flex flex-col gap-2.5" aria-label="Progress">
      {steps.map((label, index) => (
        <li key={label} className={`flex items-center gap-2.5 text-ui ${index <= step ? "text-ink" : "text-ink-3"}`} aria-current={index === step ? "step" : undefined}>
          {index < step ? (
            <Icon icon={CheckmarkCircle02Icon} size={18} className="text-pine-ink" aria-hidden="true" />
          ) : index === step ? (
            <Spinner />
          ) : (
            <span className="grid size-[18px] place-items-center" aria-hidden="true">
              <span className="size-2 rounded-full bg-line-strong" />
            </span>
          )}
          {label}
          {index < step ? <span className="sr-only"> (done)</span> : null}
        </li>
      ))}
    </ol>
  );
}

const SCORE_TONE = {
  strong: "bg-mint-wash text-pine-ink",
  fair: "bg-sunken text-ink",
  "needs work": "bg-copper-wash text-copper-ink",
} as const;

/** What the report shows: the editor's stored report, or a public check's (out of `max` when its writing review was skipped). */
export type AtsReportView = Pick<AtsReport, "score" | "checkedAt" | "jobLabel" | "areas" | "keywords" | "topFixes"> & { max?: number };

/** A check's result: the score, top fixes, each area's problems, and the job's keywords. Shared with the public checker. */
export function Report({
  report,
  stale = false,
  onLocate,
  onFixWithAi,
}: {
  report: AtsReportView;
  stale?: boolean;
  onLocate?: (at: AtsLocation) => void;
  onFixWithAi?: (at: AtsLocation | null, prompt: string) => void;
}) {
  const max = report.max ?? 100;
  const word = atsScoreWord(Math.round((report.score / Math.max(max, 1)) * 100));
  const checked = new Date(report.checkedAt);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="flex items-baseline gap-1.5 text-ink">
            <span className={`${HEADLINE} font-display leading-none tabular-nums`}>{report.score}</span>
            <span className="text-strong font-semibold text-ink-3">/ {max}</span>
          </p>
          <p className="mt-2 text-meta text-ink-3">
            {report.jobLabel ? `Checked against ${report.jobLabel}` : "Checked without a job description"} ·{" "}
            <time dateTime={report.checkedAt}>
              {checked.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </time>
          </p>
        </div>
        <span className={`rounded-chip px-3.5 py-1.5 text-body font-semibold forced-colors:border ${SCORE_TONE[word]}`}>{word}</span>
      </div>

      {stale ? (
        <p className="rounded-well bg-paper-tint px-4 py-3 text-ui leading-snug text-ink ring-1 ring-line-strong">
          From before your last edits. Use “Check again” above to score the resume as it is now.
        </p>
      ) : null}

      {report.topFixes.length ? (
        <section className="rounded-well bg-mint-wash px-4 py-3 text-pine-ink" aria-label="Top fixes">
          <p className="font-bold">Fix these first</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-ui leading-relaxed">
            {report.topFixes.map((fix, index) => (
              <li key={index}>{fix}</li>
            ))}
          </ol>
        </section>
      ) : null}

      <ul className="flex flex-col divide-y divide-line border-y border-line">
        {report.areas.map((area) => (
          <AreaRow key={area.area} area={area} onLocate={onLocate} onFixWithAi={onFixWithAi} />
        ))}
      </ul>

      {report.keywords?.length ? <Keywords keywords={report.keywords} /> : null}
    </div>
  );
}

function AreaRow({
  area,
  onLocate,
  onFixWithAi,
}: {
  area: AtsAreaResult;
  onLocate?: (at: AtsLocation) => void;
  onFixWithAi?: (at: AtsLocation | null, prompt: string) => void;
}) {
  // A skipped area (max 0) has nothing earned and nothing to fix: it shows its note.
  const skipped = area.max === 0;
  const full = !skipped && area.points >= area.max;
  return (
    <li className="py-4">
      <details open={skipped || (area.problems.length > 0 && !full)} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2 text-strong font-bold text-ink">
            {skipped ? (
              <span className="grid size-[18px] place-items-center" aria-hidden="true">
                <span className="h-0.5 w-2.5 rounded-full bg-line-strong" />
              </span>
            ) : full ? (
              <Icon icon={CheckmarkCircle02Icon} size={18} className="text-pine-ink" aria-hidden="true" />
            ) : (
              <Icon icon={AlertCircleIcon} size={18} className="text-copper-ink" aria-hidden="true" />
            )}
            {area.label}
          </span>
          <span className="text-ui font-semibold text-ink-2 tabular-nums">
            {skipped ? (
              <span className="font-medium text-ink-3">Not checked</span>
            ) : (
              <>
                {area.points} <span className="text-ink-3">/ {area.max}</span>
                <span className="sr-only"> points</span>
              </>
            )}
            {area.problems.length ? (
              <span className="ml-2 font-medium text-ink-3">
                · {area.problems.length} {area.problems.length === 1 ? "problem" : "problems"}
              </span>
            ) : null}
          </span>
        </summary>
        {area.note ? <p className="mt-1 text-meta text-ink-2">{area.note}</p> : null}
        {area.problems.length ? (
          <ul className="mt-2 flex flex-col gap-3">
            {area.problems.map((problem, index) => (
              <Problem key={index} problem={problem} onLocate={onLocate} onFixWithAi={onFixWithAi} />
            ))}
          </ul>
        ) : full ? (
          <p className="mt-1 text-meta text-ink-2">Nothing to fix here.</p>
        ) : null}
      </details>
    </li>
  );
}

function Problem({
  problem,
  onLocate,
  onFixWithAi,
}: {
  problem: AtsProblem;
  onLocate?: (at: AtsLocation) => void;
  onFixWithAi?: (at: AtsLocation | null, prompt: string) => void;
}) {
  const locate = onLocate && problem.at ? problem.at : null;
  const aiPrompt = onFixWithAi ? problem.aiPrompt : null;
  return (
    <li className="rounded-well bg-paper-tint px-4 py-3">
      <p className="text-ui leading-snug font-semibold text-ink">{problem.message}</p>
      <p className="mt-1 text-ui leading-relaxed text-ink-2">
        <span className="font-semibold text-ink">How to fix: </span>
        {problem.fix}
      </p>
      {locate || aiPrompt ? (
        <div className="mt-1.5 flex flex-wrap gap-x-1">
          {locate ? (
            <button type="button" className={`${FLAT_BUTTON} -ml-3`} onClick={() => onLocate?.(locate)}>
              <Icon icon={Location01Icon} size={18} aria-hidden="true" />
              Show me where
            </button>
          ) : null}
          {aiPrompt ? (
            <button type="button" className={`${FLAT_BUTTON} ${locate ? "" : "-ml-3"}`} onClick={() => onFixWithAi?.(problem.at, aiPrompt)}>
              <Icon icon={MagicWand01Icon} size={18} aria-hidden="true" />
              Fix with AI
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function Keywords({ keywords }: { keywords: NonNullable<AtsReport["keywords"]> }) {
  const found = keywords.filter((keyword) => keyword.found);
  const missing = keywords.filter((keyword) => !keyword.found);
  return (
    <section aria-label="Keywords from the job" className="flex flex-col gap-3">
      <h3 className="text-strong font-bold text-ink">Keywords from the job</h3>
      {[
        { title: "Found in your resume", list: found, tone: "bg-mint-wash text-pine-ink" },
        { title: "Missing", list: missing, tone: "bg-copper-wash text-copper-ink" },
      ].map((group) =>
        group.list.length ? (
          <div key={group.title}>
            <p className="text-meta font-semibold text-ink-2">
              {group.title} <span className="tabular-nums text-ink-3">({group.list.length})</span>
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {group.list.map((keyword) => (
                <li key={keyword.skill} className={`rounded-[10px] px-2.5 py-1 text-meta font-semibold ${group.tone}`}>
                  {keyword.skill}
                  {keyword.importance === "PREFERRED" ? <span className="font-medium opacity-80"> · nice to have</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      {missing.length ? (
        <p className="text-meta leading-snug text-ink-2">
          Add a missing skill only if you really have it, in the words the job uses. If you don’t yet, your roadmap is the place to build it.
        </p>
      ) : null}
    </section>
  );
}
