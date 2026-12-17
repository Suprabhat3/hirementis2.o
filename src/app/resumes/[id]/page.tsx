import { Suspense } from "react";

import { BackLink, LoadingNote } from "@/components/app/app-shell";
import { Editor, type EditorResume } from "@/components/resume/editor/editor";
import { jobLabel, readParsedJob } from "@/modules/jobs/read";
import { loadJobOptions } from "@/modules/resumes/jobs";
import { loadResume, requireResumeUser, resumeAiUsage } from "@/modules/resumes/queries";
import { loadProfileUpdateList, loadSuggestions } from "@/modules/resumes/suggestions";
import type { AtsReport } from "@/modules/resumes/types";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ panel?: string | string[] }> };

export default function ResumeEditorPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<EditorFallback />}>
      <ResumeEditor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ResumeEditor({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = await requireResumeUser(`/resumes/${id}`);
  const resume = await loadResume(user.id, id);
  const [usage, suggestions, profileUpdates, jobOptions] = await Promise.all([
    resumeAiUsage(user.id),
    loadSuggestions(user.id),
    loadProfileUpdateList(user.id, { content: resume.content, profileSyncedAt: resume.profileSyncedAt }),
    loadJobOptions(user.id),
  ]);
  const parsedJob = resume.jobDescription ? readParsedJob(resume.jobDescription.parsed) : null;

  const editorResume: EditorResume = {
    id: resume.id,
    title: resume.title,
    snapshot: { templateKey: resume.templateKey, design: resume.design, content: resume.content },
    updatedAt: resume.updatedAt.toISOString(),
    ats: readAtsReport(resume.ats),
    jobDescriptionId: resume.jobDescriptionId,
    tailoredFor: resume.jobDescription ? (parsedJob ? jobLabel(parsedJob) : resume.jobDescription.title || resume.jobDescription.company) : null,
  };

  return (
    <>
      <BackLink href="/resumes">All resumes</BackLink>
      <div className="mt-2">
        {/* Not keyed by updatedAt: a revalidation after a save must not remount the editor and drop its undo history. */}
        <Editor
          key={editorResume.id}
          resume={editorResume}
          usage={usage}
          suggestions={suggestions}
          profileUpdates={profileUpdates}
          jobOptions={jobOptions}
          timeZone={user.timezone}
          initialPanel={query.panel === "ats" ? "ats" : null}
        />
      </div>
    </>
  );
}

/** Resume.ats as stored, or null when it's missing or from an older shape. */
function readAtsReport(value: unknown): AtsReport | null {
  if (!value || typeof value !== "object") return null;
  const report = value as Partial<AtsReport>;
  return report.version === 1 && typeof report.score === "number" && typeof report.hash === "string" && Array.isArray(report.areas)
    ? (report as AtsReport)
    : null;
}

function EditorFallback() {
  return (
    <div className="flex flex-col gap-6">
      <LoadingNote>Opening your resume…</LoadingNote>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="h-11 w-36 rounded-full bg-sunken" />
        <div className="h-10 w-96 max-w-full rounded-full bg-sunken" />
        <div className="flex flex-wrap gap-3">
          {[0, 1, 2, 3, 4].map((index) => (
            <div key={index} className="h-11 w-28 rounded-full bg-sunken" />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="grid gap-8 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <div className="h-[36rem] rounded-paper bg-sunken" />
        <div className="h-[36rem] rounded-card bg-sunken max-[979.98px]:hidden" />
      </div>
    </div>
  );
}
