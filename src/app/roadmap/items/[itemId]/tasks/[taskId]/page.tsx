import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ActionForm } from "@/components/learning/action-form";
import { FlashcardDeck } from "@/components/learning/flashcard-deck";
import { BackLink, LearningFallback, LearningShell } from "@/components/learning/learning-shell";
import { LessonView } from "@/components/learning/lesson-view";
import { Markdown } from "@/components/learning/markdown";
import { ProjectForm } from "@/components/learning/project-form";
import { QuizForm } from "@/components/learning/quiz-form";
import { ReportProblem } from "@/components/learning/report-problem";
import { TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/components/learning/task-list";
import { WrittenForm } from "@/components/learning/written-form";
import { Icon } from "@/components/ui/icon";
import type { PersonalTask } from "@/lib/ai/schemas/tasks";
import { readSession } from "@/modules/auth/session";
import { markLessonDone, skipTask, submitWritten } from "@/modules/learning/actions";
import { loadTaskView } from "@/modules/learning/queries";
import type { TaskView } from "@/modules/learning/types";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

export const metadata: Metadata = { title: "Learning task", robots: { index: false } };

type Params = Promise<{ itemId: string; taskId: string }>;

export default function TaskPage({ params }: { params: Params }) {
  return (
    <LearningShell>
      <Suspense fallback={<LearningFallback />}>
        <TaskDetails params={params} />
      </Suspense>
    </LearningShell>
  );
}

async function TaskDetails({ params }: { params: Params }) {
  const { itemId, taskId } = await params;
  const itemHref = `/roadmap/items/${itemId}`;
  const taskHref = `${itemHref}/tasks/${taskId}`;
  const session = await readSession(new Headers(await headers()));
  if (!session?.user.emailVerified) redirect(`/sign-in?next=${encodeURIComponent(taskHref)}`);
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  const task = await loadTaskView(session.user.id, itemId, taskId);
  if (!task) notFound();

  const canSkip = task.canSubmit && !task.required && task.status !== "COMPLETED";

  return (
    <>
      <BackLink href={itemHref}>Back to item</BackLink>
      <div className="mt-6 flex w-full max-w-[760px] flex-col gap-7">
        <header>
          <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.05] font-bold tracking-[-0.03em] wrap-anywhere text-ink">{task.title}</h1>
          <p className="mt-2 text-sm wrap-anywhere text-ink-2">{task.itemTitle} · {TASK_TYPE_LABELS[task.type]} · {task.estMinutes} min</p>
          <p role="status" className="mt-3 inline-flex rounded-chip bg-sunken px-3 py-1.5 text-sm font-semibold text-ink-2">
            {TASK_STATUS_LABELS[task.status]}{task.required ? "" : " · Optional"}
          </p>
        </header>
        <TaskContent task={task} itemHref={itemHref} />
        {canSkip ? <ActionForm action={skipTask.bind(null, task.id)} label="Skip optional task" pendingLabel="Skipping…" /> : null}
        <div className={`flex flex-wrap items-center gap-4 border-t border-line pt-5 ${task.canReport ? "justify-between" : "justify-end"}`}>
          {task.canReport ? <ReportProblem taskId={task.id} /> : null}
          {task.nextTaskId ? (
            <Link href={`${itemHref}/tasks/${task.nextTaskId}`} className="btn btn-clay">
              Next task <Icon icon={ArrowRight02Icon} size={18} aria-hidden="true" />
            </Link>
          ) : (
            <Link href={itemHref} className="quiet-link inline-flex min-h-11 items-center">Back to item</Link>
          )}
        </div>
      </div>
    </>
  );
}

function TaskContent({ task, itemHref }: { task: TaskView; itemHref: string }) {
  const { content, feedback, canSubmit } = task;
  if (!content) return <p className="rounded-well bg-amber-wash px-4 py-3 text-amber-ink">This task’s content is unavailable.</p>;

  switch (content.type) {
    case "LESSON":
      return (
        <>
          <LessonView lesson={content} />
          {canSubmit ? (
            <ActionForm
              action={markLessonDone.bind(null, task.id)}
              label="Mark as done"
              pendingLabel="Saving…"
              primary
              done={task.status === "COMPLETED"}
            />
          ) : null}
        </>
      );
    case "FLASHCARDS":
      return <FlashcardDeck cards={content.cards} taskId={task.id} canFinish={canSubmit} done={task.status === "COMPLETED"} />;
    case "QUIZ":
      return (
        <QuizForm
          taskId={task.id}
          itemHref={itemHref}
          questions={content.questions}
          lastGrade={feedback?.kind === "quiz" ? feedback : null}
          canSubmit={canSubmit}
        />
      );
    default: {
      const lastGrade = feedback?.kind === "ai" ? feedback : null;
      return (
        <>
          <TaskBrief content={content} showChecklist={!canSubmit || content.type !== "PROJECT"} />
          {content.type === "PROJECT"
            ? <ProjectForm taskId={task.id} checklist={content.checklist} lastGrade={lastGrade} canSubmit={canSubmit} />
            : <WrittenForm action={submitWritten.bind(null, task.id)} lastGrade={lastGrade} canSubmit={canSubmit} />}
        </>
      );
    }
  }
}

function TaskBrief({ content, showChecklist }: { content: PersonalTask; showChecklist: boolean }) {
  return (
    <section aria-label="Task instructions" className="flex min-w-0 flex-col gap-5 rounded-paper bg-paper p-5 shadow-paper sm:p-6">
      <Markdown>{content.brief}</Markdown>
      {content.steps.length ? (
        <div>
          <h2 className="text-lg font-bold text-ink">Steps</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
        </div>
      ) : null}
      {showChecklist && content.checklist.length ? (
        <div>
          <h2 className="text-lg font-bold text-ink">Checklist</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.checklist.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
