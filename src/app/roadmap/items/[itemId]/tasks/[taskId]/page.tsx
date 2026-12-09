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
import { TaskStatusChip } from "@/components/learning/status-chip";
import { TASK_TYPE_LABELS } from "@/components/learning/task-list";
import { HEADLINE } from "@/components/app/app-shell";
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
      <header className="mt-6 max-w-[900px]">
        <h1 className={`${HEADLINE} wrap-anywhere`}>{task.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <TaskStatusChip status={task.status} optional={!task.required} />
          <p className="text-sm wrap-anywhere text-ink-2">{task.itemTitle} · {TASK_TYPE_LABELS[task.type]} · {task.estMinutes} min</p>
        </div>
      </header>
      {/* Two columns from 980px: the task at a reading measure, its facts and moves in a rail. */}
      <div className="mt-8 grid items-start gap-10 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,300px)] min-[980px]:gap-12">
        <div className="flex min-w-0 max-w-[760px] flex-col gap-7">
          <TaskContent task={task} itemHref={itemHref} />
        </div>
        <aside aria-label="About this task" className="flex flex-col gap-5 min-[980px]:sticky min-[980px]:top-8">
          <section
            aria-labelledby="task-facts"
            className="rounded-card bg-raised p-6 shadow-clay-2 forced-colors:border forced-colors:border-[CanvasText]"
          >
            <h2 id="task-facts" className="text-lede leading-tight font-bold text-ink">About this task</h2>
            <dl className="mt-3 flex flex-col">
              {[
                { term: "Type", value: TASK_TYPE_LABELS[task.type] },
                { term: "Time", value: `About ${task.estMinutes} min` },
                { term: "Reward", value: task.status === "COMPLETED" ? "Earned" : task.status === "SKIPPED" ? "None, skipped" : `+${task.xp} XP`, reward: task.status === "TODO" || task.status === "IN_PROGRESS" },
                { term: "Required", value: task.required ? "Yes" : "No, optional" },
              ].map((fact) => (
                <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 first:border-t-0">
                  <dt className="text-ui text-ink-2">{fact.term}</dt>
                  <dd className={`text-right text-ui font-semibold tabular-nums ${fact.reward ? "text-amber-ink" : "text-ink"}`}>{fact.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-1 border-t border-line pt-3 text-ui text-ink-2">
              Part of{" "}
              <Link href={itemHref} className="quiet-link wrap-anywhere">{task.itemTitle}</Link>
            </p>
          </section>
          {task.nextTaskId ? (
            <Link href={`${itemHref}/tasks/${task.nextTaskId}`} className="btn btn-clay">
              Next task <Icon icon={ArrowRight02Icon} size={18} aria-hidden="true" />
            </Link>
          ) : (
            <Link href={itemHref} className="quiet-link inline-flex min-h-11 items-center self-start">Back to item</Link>
          )}
          {canSkip ? <ActionForm action={skipTask.bind(null, task.id)} label="Skip optional task" pendingLabel="Skipping…" /> : null}
          {task.canReport ? <div className="border-t border-line pt-4"><ReportProblem taskId={task.id} /></div> : null}
        </aside>
      </div>
    </>
  );
}

function TaskContent({ task, itemHref }: { task: TaskView; itemHref: string }) {
  const { content, feedback, canSubmit } = task;
  if (!content) return <p className="rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-copper-ink">This task’s content is unavailable.</p>;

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
      <Markdown headingLevel={2}>{content.brief}</Markdown>
      {content.steps.length ? (
        <div>
          <h2 className="text-lede leading-snug font-bold text-ink">Steps</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
        </div>
      ) : null}
      {showChecklist && content.checklist.length ? (
        <div>
          <h2 className="text-lede leading-snug font-bold text-ink">Checklist</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.checklist.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
