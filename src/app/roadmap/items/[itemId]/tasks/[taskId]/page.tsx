import { Illustration } from "@/components/art/illustration";
import { ArrowRight02Icon, CheckmarkCircle02Icon, PlayCircleIcon, CircleIcon } from "@hugeicons/core-free-icons";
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
import { TaskProgress } from "@/components/learning/task-progress";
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
  const required = task.steps.filter((step) => step.required);
  const done = required.filter((step) => step.status === "COMPLETED").length;
  const next = required.find((step) => step.status !== "COMPLETED" && step.id !== task.id);

  return (
    <>
      <BackLink href={itemHref}>Back to module</BackLink>
      <div className="mt-5 grid items-start gap-9 min-[980px]:grid-cols-[minmax(0,1fr)_minmax(0,340px)] min-[1100px]:gap-14">
        <div className="flex min-w-0 flex-col gap-7">
          <header className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="mb-3 text-ui font-semibold text-pine-ink">
                {TASK_TYPE_LABELS[task.type]} · {task.estMinutes} min · {task.required ? "Required" : "Optional"}
              </p>
              <h1 className={`${HEADLINE} wrap-anywhere`}>{task.title}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <TaskStatusChip status={task.status} />
                {(task.status === "TODO" || task.status === "IN_PROGRESS") && (
                  <span className="rounded-full bg-amber-wash px-3 py-1 text-ui font-bold text-amber-ink">
                    +{task.xp} XP
                  </span>
                )}
              </div>
            </div>
            {task.type === "LESSON" && (
              <div className="hidden w-1/5 max-w-40 sm:block">
                <Illustration name="onboarding-step-review" />
              </div>
            )}
          </header>
          <TaskContent task={task} itemHref={itemHref} />
          {task.status === "COMPLETED" && (
            <section className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="text-heading font-bold text-pine-ink">
                  {task.moduleComplete ? "Module complete" : "Task complete"}
                </h2>
                <p className="mt-1 wrap-anywhere text-ink-2">
                  {next
                    ? `Up next · ${next.title} · ${next.estMinutes} min`
                    : "Review your progress and see what’s unlocked."}
                </p>
              </div>
              <Link href={next ? `${itemHref}/tasks/${next.id}` : itemHref} className="btn btn-pine">
                {next ? "Next task" : "View module"} <Icon icon={ArrowRight02Icon} />
              </Link>
              <Link href="/roadmap" className="quiet-link">
                Today’s plan
              </Link>
            </section>
          )}
        </div>
        <aside aria-label="About this task" className="flex flex-col gap-5 min-[980px]:sticky min-[980px]:top-8">
          <section
            aria-label="Module progress"
            className="rounded-card bg-raised p-5 shadow-clay-2 sm:p-6 forced-colors:border"
          >
            <h2 className="text-lede leading-tight font-bold wrap-anywhere">
              <Link className="hover:underline" href={itemHref}>
                {task.itemTitle}
              </Link>
            </h2>
            <p className="mt-4 text-ui font-semibold text-ink-2">
              {done} of {required.length} required tasks complete
            </p>
            <TaskProgress done={done} total={required.length} />
            <ol className="mt-4 space-y-1">
              {task.steps.map((step) => (
                <li key={step.id}>
                  <Link
                    href={`${itemHref}/tasks/${step.id}`}
                    aria-current={step.id === task.id ? "page" : undefined}
                    className="flex items-start gap-3 rounded-well px-3 py-3 text-ui wrap-anywhere hover:bg-paper aria-[current=page]:bg-mint-wash aria-[current=page]:font-bold aria-[current=page]:text-pine-ink"
                  >
                    <Icon
                      className="mt-0.5 shrink-0 text-pine-ink"
                      icon={
                        step.status === "COMPLETED"
                          ? CheckmarkCircle02Icon
                          : step.id === task.id
                            ? PlayCircleIcon
                            : CircleIcon
                      }
                    />
                    <span className="min-w-0">
                      {step.title}
                      <span className="mt-1 block text-meta font-medium text-ink-2">
                        {step.status === "COMPLETED"
                          ? "Done"
                          : step.status === "SKIPPED"
                            ? "Skipped"
                            : step.id === task.id
                              ? "You’re here"
                              : TASK_TYPE_LABELS[step.type]}{" "}
                        · {step.estMinutes} min{!step.required && " · Optional"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
          {canSkip ? (
            <ActionForm action={skipTask.bind(null, task.id)} label="Skip optional task" pendingLabel="Skipping…" />
          ) : null}
          {task.canReport ? (
            <div className="border-t border-line pt-4">
              <ReportProblem taskId={task.id} />
            </div>
          ) : null}
        </aside>
      </div>
    </>
  );
}

function TaskContent({ task, itemHref }: { task: TaskView; itemHref: string }) {
  const { content, feedback, canSubmit } = task;
  if (!content)
    return (
      <p className="rounded-well border-2 border-copper bg-copper-wash px-4 py-3 text-copper-ink">
        This task’s content is unavailable.
      </p>
    );

  switch (content.type) {
    case "LESSON":
      return (
        <LessonView lesson={content} title={task.title} key={task.id}>
          {canSubmit ? (
            <ActionForm
              action={markLessonDone.bind(null, task.id)}
              label="Complete lesson"
              pendingLabel="Saving…"
              primary
              done={task.status === "COMPLETED"}
            />
          ) : null}
        </LessonView>
      );
    case "FLASHCARDS":
      return (
        <FlashcardDeck
          cards={content.cards}
          taskId={task.id}
          canFinish={canSubmit}
          done={task.status === "COMPLETED"}
        />
      );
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
          {content.type === "PROJECT" ? (
            <ProjectForm taskId={task.id} checklist={content.checklist} lastGrade={lastGrade} canSubmit={canSubmit} />
          ) : (
            <WrittenForm action={submitWritten.bind(null, task.id)} lastGrade={lastGrade} canSubmit={canSubmit} />
          )}
        </>
      );
    }
  }
}

function TaskBrief({ content, showChecklist }: { content: PersonalTask; showChecklist: boolean }) {
  return (
    <section
      aria-label="Task instructions"
      className="flex min-w-0 flex-col gap-5 rounded-paper bg-paper p-5 shadow-paper sm:p-6"
    >
      <Markdown headingLevel={2}>{content.brief}</Markdown>
      {content.steps.length ? (
        <div>
          <h2 className="text-lede leading-snug font-bold text-ink">Steps</h2>
          <ol className="mt-1 list-decimal space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </div>
      ) : null}
      {showChecklist && content.checklist.length ? (
        <div>
          <h2 className="text-lede leading-snug font-bold text-ink">Checklist</h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 wrap-anywhere text-ink-2">
            {content.checklist.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
