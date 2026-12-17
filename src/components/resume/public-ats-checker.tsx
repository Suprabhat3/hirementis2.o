"use client";

import { ArrowRight02Icon, Cancel01Icon, Pdf01Icon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";
import { useId, useRef, useState, useSyncExternalStore, type DragEvent, type FormEvent } from "react";

import { HEADLINE } from "@/components/app/headline";
import { Illustration } from "@/components/art/illustration";
import { Icon } from "@/components/ui/icon";
import { ROLE_GROUPS } from "@/modules/onboarding/roles";
import type { PublicAtsReport } from "@/modules/resumes/ats-text";
import { PUBLIC_ATS_LIMITS } from "@/modules/resumes/config";

import { Report, RunningState } from "./ats-panel";
import { ErrorNotice, QUIET_BUTTON, TEXTAREA } from "./panel-parts";

/*
 * The public ATS checker (docs/RESUME_BUILDER_PLAN.md § 14.2): upload a PDF,
 * optionally pick a role or paste a job, get the score with what to fix, then
 * the pitch. Open without sign-in. The 3-a-day limit lives in localStorage:
 * a courtesy limit, easy to clear; the server caps the AI on its own.
 */

const STORE_KEY = "hm:ats-checks";
const STORE_EVENT = "hm:ats-checks";
const PER_DAY = PUBLIC_ATS_LIMITS.checksPerBrowserPerDay;
const STEPS = ["Reading your PDF", "Finding your details and headings", "Matching keywords", "Reviewing your writing"] as const;

type Target = "none" | "role" | "job";

const TARGETS: { value: Target; label: string }[] = [
  { value: "none", label: "No job" },
  { value: "role", label: "A role" },
  { value: "job", label: "Job post" },
];

const localDay = () => {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
};

/** Checks used today in this browser. Unreadable storage counts as none used. */
function readUsed() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null") as { day?: string; used?: number } | null;
    return stored?.day === localDay() ? Math.max(0, Number(stored.used) || 0) : 0;
  } catch {
    return 0;
  }
}

function recordUse() {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ day: localDay(), used: readUsed() + 1 }));
  } catch {
    // Private mode or full storage: the server's cap still applies.
  }
  window.dispatchEvent(new Event(STORE_EVENT));
}

function subscribeUsed(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORE_EVENT, onChange);
  };
}

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const isPdf = (file: File) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

type Result = { report: PublicAtsReport; role: string | null };

export function PublicAtsChecker({ signedIn }: { signedIn: boolean }) {
  // Null until mounted: the server can't see this browser's count.
  const used = useSyncExternalStore(subscribeUsed, readUsed, () => null);
  const left = used === null ? PER_DAY : Math.max(0, PER_DAY - used);

  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<Target>("none");
  const [role, setRole] = useState("");
  const [job, setJob] = useState("");
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const inputId = useId();
  const roleId = useId();
  const jobId = useId();
  const jobHintId = useId();
  const leftId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  function choose(next: File | undefined) {
    setError(null);
    if (!next) return;
    if (!isPdf(next)) return setError("That file isn’t a PDF. Export your resume as a PDF and upload that.");
    if (next.size > PUBLIC_ATS_LIMITS.maxBytes) return setError(`That PDF is over ${PUBLIC_ATS_LIMITS.maxBytes / 1024 / 1024} MB. Export it again without large images.`);
    setFile(next);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!running) choose(event.dataTransfer.files[0]);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running) return;
    setError(null);
    if (!file) return setError("Choose a PDF of your resume first.");
    if (left <= 0) return;
    if (target === "role" && !role) return setError("Pick a role, or choose “No job”.");
    const jobText = job.trim();
    if (target === "job" && jobText.length < PUBLIC_ATS_LIMITS.jobDescriptionMinChars) {
      return setError("That job description is too short to check against. Paste the whole post.");
    }

    const body = new FormData();
    body.set("file", file);
    if (target === "role") body.set("role", role);
    if (target === "job") body.set("job", jobText);

    setRunning(true);
    if (status.current) status.current.textContent = "Checking your resume. This takes about 10 seconds.";
    let data: { ok: true; report: PublicAtsReport } | { ok: false; error: string } | null = null;
    try {
      const response = await fetch("/api/ats-check", { method: "POST", body });
      data = await response.json();
    } catch {
      data = null;
    }
    setRunning(false);

    if (!data?.ok) {
      const message = data?.error ?? "The check couldn’t run. Check your connection and try again.";
      setError(message);
      if (status.current) status.current.textContent = "";
      return;
    }
    recordUse();
    setResult({ report: data.report, role: target === "role" ? role : null });
    if (status.current) status.current.textContent = `Check done. Score ${data.report.score} out of ${data.report.max}.`;
    // Move to the result: on phones it's below the form.
    requestAnimationFrame(() => {
      resultHeading.current?.focus({ preventScroll: true });
      resultHeading.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    });
  }

  const spent = left <= 0 && !running;
  const leftLine =
    used === null
      ? `${PER_DAY} free checks a day.`
      : spent
        ? null
        : `${left} of ${PER_DAY} free ${left === 1 ? "check" : "checks"} left today.`;

  return (
    <div className="grid items-start gap-x-12 gap-y-10 min-[980px]:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <p ref={status} aria-live="polite" className="sr-only" />

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-7 min-[980px]:sticky min-[980px]:top-28">
        {/* 1. The file */}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!running) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center gap-4 rounded-card bg-sunken px-5 py-7 text-center shadow-clay-press outline-3 outline-offset-3 transition-[outline-color] forced-colors:border forced-colors:border-[CanvasText] ${
            dragging ? "outline-pine" : "outline-transparent"
          }`}
        >
          {file ? (
            <div className="flex w-full items-center gap-3 rounded-well bg-paper px-4 py-3 text-left shadow-paper">
              <Icon icon={Pdf01Icon} size={24} className="shrink-0 text-pine-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{file.name}</span>
                <span className="block text-meta text-ink-3">{formatSize(file.size)}</span>
              </span>
              <button
                type="button"
                disabled={running}
                className={`${QUIET_BUTTON} -mr-2 shrink-0`}
                onClick={() => {
                  setFile(null);
                  if (fileInput.current) fileInput.current.value = "";
                  fileInput.current?.focus();
                }}
              >
                <Icon icon={Cancel01Icon} size={18} aria-hidden="true" />
                Remove<span className="sr-only"> {file.name}</span>
              </button>
            </div>
          ) : (
            <>
              <Illustration name="resume-ats" className="w-32" loading="eager" />
              <div>
                <p className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">Drop your resume here</p>
                <p className="mt-1 text-ui text-ink-2">
                  PDF, up to {PUBLIC_ATS_LIMITS.maxBytes / 1024 / 1024} MB and {PUBLIC_ATS_LIMITS.maxPages} pages.
                </p>
              </div>
            </>
          )}
          <input
            ref={fileInput}
            id={inputId}
            type="file"
            accept=".pdf,application/pdf"
            className="peer sr-only"
            disabled={running}
            onChange={(event) => choose(event.target.files?.[0])}
          />
          <label
            htmlFor={inputId}
            className={`btn btn-clay cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-pine`}
          >
            {file ? "Choose another PDF" : "Choose a PDF"}
          </label>
        </div>

        {/* 2. What to check it against */}
        <fieldset className="flex min-w-0 flex-col gap-3" disabled={running}>
          <legend className="field-label mb-3 text-ink">Check keywords against</legend>
          <div className="flex rounded-full bg-sunken p-1 shadow-clay-press forced-colors:border forced-colors:border-[CanvasText]">
            {TARGETS.map((option) => (
              <label
                key={option.value}
                className="relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-3 text-ui font-semibold text-ink-2 transition-[background-color,box-shadow,color] hover:text-ink has-[input:checked]:bg-raised has-[input:checked]:text-ink has-[input:checked]:shadow-clay-1 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-pine forced-colors:has-[input:checked]:border forced-colors:has-[input:checked]:border-[Highlight]"
              >
                <input
                  type="radio"
                  name="target"
                  value={option.value}
                  checked={target === option.value}
                  onChange={() => {
                    setTarget(option.value);
                    setError(null);
                  }}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>

          {target === "none" ? (
            <p className="text-meta leading-snug text-ink-2">Without a job, the keyword points go to the writing review instead.</p>
          ) : target === "role" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={roleId} className="sr-only">
                Role
              </label>
              <select id={roleId} value={role} onChange={(event) => setRole(event.target.value)} className="field-input min-h-14 cursor-pointer text-body">
                <option value="" disabled>
                  Choose a role
                </option>
                {ROLE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.roles.map((option) => (
                      <option key={option.name} value={option.name}>
                        {option.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p className="text-meta leading-snug text-ink-2">We check for the skills job posts for this role usually ask for.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={jobId} className="sr-only">
                Job description
              </label>
              <textarea
                id={jobId}
                value={job}
                maxLength={PUBLIC_ATS_LIMITS.jobDescriptionChars}
                rows={7}
                aria-describedby={jobHintId}
                placeholder="Paste the whole job post: the role, what you’d do, and what they ask for."
                onChange={(event) => setJob(event.target.value)}
                className={`${TEXTAREA} bg-paper`}
              />
              <p id={jobHintId} className="text-meta leading-snug text-ink-2">
                We read the skills it asks for and check your resume for each one.
              </p>
            </div>
          )}
        </fieldset>

        {error ? <ErrorNotice>{error}</ErrorNotice> : null}

        {/* 3. Run */}
        <div className="flex flex-col gap-3">
          {spent ? (
            <div className="rounded-well bg-paper-tint px-4 py-3 text-ui leading-snug text-ink ring-1 ring-line-strong">
              <p className="font-semibold">You’ve used today’s {PER_DAY} free checks.</p>
              <p className="mt-1 text-ink-2">
                {signedIn ? (
                  <>
                    Your{" "}
                    <Link href="/resumes" className="font-semibold text-pine-ink">
                      resume builder
                    </Link>{" "}
                    checks your resumes there, 10 times a day.
                  </>
                ) : (
                  <>
                    They’re back tomorrow. Or{" "}
                    <Link href="/sign-up" className="font-semibold text-pine-ink">
                      sign up free
                    </Link>{" "}
                    to check resumes in the builder, 10 times a day.
                  </>
                )}
              </p>
            </div>
          ) : (
            <button
              type="submit"
              className={`btn ${result ? "btn-clay" : "btn-pine"} w-full sm:w-auto sm:self-start`}
              aria-busy={running || undefined}
              aria-describedby={leftId}
            >
              {running ? "Checking…" : result ? "Check again" : "Check my resume"}
            </button>
          )}
          <p id={leftId} className="flex items-center gap-2 text-meta text-ink-3">
            <Icon icon={SquareLock02Icon} size={16} className="shrink-0" aria-hidden="true" />
            <span>
              {leftLine ? `${leftLine} ` : ""}Your resume isn’t saved: it’s read once and forgotten.
            </span>
          </p>
        </div>
      </form>

      {/* The result, or what the check looks at */}
      <div className="flex min-w-0 flex-col gap-8">
        <section
          aria-labelledby="ats-result-heading"
          className="rounded-paper bg-paper px-5 py-6 text-ink shadow-paper forced-colors:border forced-colors:border-[CanvasText] sm:px-8 sm:py-8"
        >
          <h2
            id="ats-result-heading"
            ref={resultHeading}
            tabIndex={-1}
            className="scroll-mt-28 font-display text-title leading-tight font-bold tracking-[-0.015em] text-balance"
          >
            {running ? "Checking your resume" : result ? "Your ATS score" : "What the check looks at"}
          </h2>
          <div className="mt-5">
            {running ? (
              <div className="flex flex-col gap-6">
                <Illustration name="loading-stones" className="w-40" loading="eager" />
                <RunningState steps={STEPS} />
              </div>
            ) : result ? (
              <Report report={result.report} />
            ) : (
              <Explainer />
            )}
          </div>
        </section>

        {result && !running ? <Pitch result={result} signedIn={signedIn} /> : null}
      </div>
    </div>
  );
}

const AREAS: { label: string; points: string; detail: string }[] = [
  { label: "Readable by ATS software", points: "25", detail: "Your name, email and phone found in the text, standard headings, one date format, and no columns or tables that scramble the reading order." },
  { label: "Structure and length", points: "15", detail: "Pages for your experience, bullet points of a readable length, and a headline or summary at the top." },
  { label: "Keywords for the job", points: "30", detail: "Whether the skills the role or job post asks for appear on your resume." },
  { label: "Writing", points: "30", detail: "Each bullet scored for a strong verb, a clear result and plain wording, with the fixes worth making first." },
];

function Explainer() {
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[60ch] text-body leading-relaxed text-ink-2">
        There’s no single official ATS score. This reads your PDF the way applicant tracking software does and scores what it and recruiters look for, out of 100.
      </p>
      <ul className="flex flex-col divide-y divide-line border-y border-line">
        {AREAS.map((area) => (
          <li key={area.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 py-4">
            <p className="text-strong font-bold text-ink">{area.label}</p>
            <p className="text-ui font-semibold text-ink-3 tabular-nums">
              {area.points}
              <span className="sr-only"> points</span>
            </p>
            <p className="col-span-2 max-w-[62ch] text-ui leading-relaxed text-ink-2">{area.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const listFormat = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

/** After the score: what HireMentis does about it. Quieter when the resume is already good. */
function Pitch({ result, signedIn }: { result: Result; signedIn: boolean }) {
  const { report, role } = result;
  const percent = Math.round((report.score / Math.max(report.max, 1)) * 100);
  const low = percent < 60;
  const missing = (report.keywords ?? []).filter((keyword) => !keyword.found && keyword.importance !== "PREFERRED").slice(0, 3).map((keyword) => keyword.skill);
  const signUp = role ? `/sign-up?role=${encodeURIComponent(role)}` : "/sign-up";

  return (
    <section aria-labelledby="ats-pitch-heading" className="rounded-card bg-raised px-6 py-7 shadow-clay-2 forced-colors:border forced-colors:border-[CanvasText] sm:px-8">
      <h2 id="ats-pitch-heading" className={low ? `${HEADLINE} font-display leading-tight text-balance text-ink` : "font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink"}>
        {low ? "Your resume is losing you interviews." : "Good base. Now make it fit every job."}
      </h2>
      <p className="mt-3 max-w-[56ch] text-body leading-relaxed text-ink-2">
        {low
          ? "HireMentis rebuilds it from your profile, rewrites weak bullets with you, and tailors it to each job."
          : "Tailor it to every job you apply for, and practise the interview with an AI interviewer."}
      </p>
      {missing.length ? (
        <p className="mt-2 max-w-[56ch] text-body leading-relaxed text-ink-2">
          The job asks for <span className="font-semibold text-ink">{listFormat.format(missing)}</span>. Learn {missing.length === 1 ? "it" : "them"} in a roadmap made for you.
        </p>
      ) : null}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        {signedIn ? (
          <Link href="/resumes" className="btn btn-pine shrink-0 self-start whitespace-nowrap no-underline sm:self-center">
            Open your resume builder
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
        ) : (
          <>
            <Link href={signUp} className="btn btn-pine shrink-0 self-start whitespace-nowrap no-underline sm:self-center">
              Start free
              <Icon icon={ArrowRight02Icon} aria-hidden="true" />
            </Link>
            <p className="max-w-[40ch] text-meta leading-snug text-ink-2">We didn’t keep this resume, so you’ll upload it once more after signing up.</p>
          </>
        )}
      </div>
    </section>
  );
}
