import { Suspense } from "react";

import { HEADLINE, LoadingNote } from "@/components/app/app-shell";
import { Illustration } from "@/components/art/illustration";
import { NewResumeDialog } from "@/components/resume/new-resume-dialog";
import { ResumeCard, type ResumeCardData } from "@/components/resume/resume-card";
import { getDatabase } from "@/lib/db";
import { jobLabel, readParsedJob } from "@/modules/jobs/read";
import { RESUME_LIMITS, RESUME_MESSAGES, TEMPLATES } from "@/modules/resumes/config";
import { listResumes, requireResumeUser, type ResumeListEntry } from "@/modules/resumes/queries";

import { FirstResumeButton } from "./first-resume-button";

type Props = { searchParams: Promise<{ new?: string | string[] }> };

export default function ResumesPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<ResumesFallback />}>
      <Resumes searchParams={searchParams} />
    </Suspense>
  );
}

async function Resumes({ searchParams }: Props) {
  const [user, query] = await Promise.all([requireResumeUser(), searchParams]);
  const [resumes, goal] = await Promise.all([
    listResumes(user.id),
    getDatabase().goal.findFirst({ where: { userId: user.id, isActive: true }, select: { targetRole: true } }),
  ]);
  const edited = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: user.timezone });
  const atLimit = resumes.length >= RESUME_LIMITS.resumes;
  const cards: ResumeCardData[] = resumes.map((resume) => ({
    id: resume.id,
    title: resume.title,
    templateLabel: TEMPLATES[resume.templateKey].label,
    tailoredFor: tailoredLabel(resume),
    atsScore: resume.atsScore,
    edited: { iso: resume.updatedAt.toISOString(), label: edited.format(resume.updatedAt) },
    snapshot: { templateKey: resume.templateKey, design: resume.design, content: resume.content },
  }));

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className={HEADLINE}>Your resumes</h1>
          <p className="mt-3 max-w-[60ch] text-strong text-ink-2">
            Made from your profile, written up with AI, and checked the way ATS software reads them. Keep one general resume, and tailor copies for the jobs you apply to.
          </p>
        </div>
        {resumes.length ? (
          <NewResumeDialog
            defaultTitle={goal?.targetRole.slice(0, RESUME_LIMITS.titleChars) || "My resume"}
            copies={resumes.map((resume) => ({ id: resume.id, title: resume.title }))}
            disabledReason={atLimit ? RESUME_MESSAGES.limitReached : null}
            openOnLoad={query.new === "1"}
          />
        ) : null}
      </header>

      {cards.length ? (
        <section aria-labelledby="resume-list">
          <h2 id="resume-list" className="sr-only">
            {cards.length === 1 ? "1 resume" : `${cards.length} resumes`}
          </h2>
          <ul className="grid gap-7 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]">
            {cards.map((card) => (
              <ResumeCard key={card.id} resume={card} canDuplicate={!atLimit} />
            ))}
          </ul>
          <p className="mt-6 text-meta text-ink-3 tabular-nums">
            {cards.length} of {RESUME_LIMITS.resumes} resumes
          </p>
        </section>
      ) : (
        <section aria-labelledby="first-resume" className="flex flex-col items-center gap-8 rounded-paper bg-paper px-6 py-12 text-center shadow-paper sm:flex-row sm:px-12 sm:text-left">
          <Illustration name="resume-empty" className="w-44 shrink-0" />
          <div className="flex flex-col items-center gap-4 sm:items-start">
            <div>
              <h2 id="first-resume" className="font-display text-title leading-tight font-bold tracking-[-0.015em] text-ink">
                Make your first resume from your profile
              </h2>
              <p className="mt-2 max-w-[52ch] text-body text-ink-2">
                Everything you added during setup goes straight in: experience, education, projects and skills. Then edit it with a live preview, ask the AI to write it up, and download the PDF.
              </p>
            </div>
            <FirstResumeButton />
          </div>
        </section>
      )}
    </div>
  );
}

function tailoredLabel(resume: ResumeListEntry) {
  const job = resume.jobDescription;
  if (!job) return null;
  const parsed = readParsedJob(job.parsed);
  if (parsed) return jobLabel(parsed);
  return job.title || job.company || "a job";
}

function ResumesFallback() {
  return (
    <div className="flex flex-col gap-10">
      <LoadingNote>Loading your resumes…</LoadingNote>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-12 w-80 max-w-full rounded-full bg-sunken" />
        <div className="h-6 w-[32rem] max-w-full rounded-full bg-sunken" />
      </div>
      <div aria-hidden="true" className="grid gap-7 [grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))]">
        <div className="h-96 rounded-card bg-sunken" />
        <div className="h-96 rounded-card bg-sunken" />
      </div>
    </div>
  );
}
