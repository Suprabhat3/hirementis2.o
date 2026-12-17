import Link from "next/link";

import type { TaskType } from "@/generated/prisma/enums";
import type { ItemView, TaskSummary } from "@/modules/learning/types";

import { TASK_STATUS_LABELS, TaskStatusChip } from "./status-chip";
import { TaskProgress } from "./task-progress";

export { TASK_STATUS_LABELS };

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  LESSON: "Lesson",
  FLASHCARDS: "Flashcards",
  QUIZ: "Quiz",
  WRITTEN: "Written answer",
  PRACTICE: "Practice",
  PROJECT: "Project",
};

export function TaskList({ item }: { item: ItemView }) {
  const tasks = item.tasks.filter((task) => task.required || task.reason === null);
  const followUps = item.tasks.filter((task) => !task.required && task.reason !== null);
  const required = tasks.filter((task) => task.required);
  const done = required.filter((task) => task.status === "COMPLETED").length;
  const scores = new Map(item.scores.map(({ taskId, score }) => [taskId, score]));

  return (
    <div className="flex flex-col gap-8">
      {item.status === "COMPLETED" ? (
        <section aria-labelledby="item-finished" className="rounded-paper bg-mint-wash p-5 text-pine-ink sm:p-6">
          <h2 id="item-finished" className="text-title leading-tight font-bold">Module complete</h2>
          <Link className="quiet-link inline-flex min-h-11 items-center" href="/roadmap">Return to my path</Link>
          {required.length ? <p className="mt-1">You finished all {required.length} required {required.length === 1 ? "task" : "tasks"}.</p> : null}
          {item.scores.length ? (
            <div className="mt-3">
              <h3 className="font-semibold">Best scores</h3>
              <ul className="mt-1 divide-y divide-line">
                {item.tasks.flatMap((task) => {
                  const score = scores.get(task.id);
                  if (score === undefined) return [];
                  return (
                    <li key={task.id} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                      <span className="wrap-anywhere">{task.title}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{Math.round(score * 10)}/10</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}
      {tasks.length ? (
        <section aria-labelledby="item-tasks">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="item-tasks" className="text-title leading-tight font-bold text-ink">Tasks</h2>
            {required.length ? (
              <p className="text-sm font-semibold text-ink-2 tabular-nums">
                {done} of {required.length} done <span className="sr-only">among required tasks</span>
              </p>
            ) : null}
          </div>
          <TaskProgress done={done} total={required.length} />
          {item.status === "IN_PROGRESS" && <p className="mt-2 text-ui text-ink-2">Finish the required tasks to complete this module. Optional practice won’t hold you back.</p>}
          <TaskRows itemId={item.id} tasks={tasks} />
        </section>
      ) : null}
      {followUps.length ? (
        <section aria-labelledby="item-follow-ups">
          <h2 id="item-follow-ups" className="text-title leading-tight font-bold text-ink">Added for you</h2>
          <TaskRows itemId={item.id} tasks={followUps} />
        </section>
      ) : null}
    </div>
  );
}

function TaskRows({ itemId, tasks }: { itemId: string; tasks: TaskSummary[] }) {
  return (
    <ol className="mt-3 divide-y divide-line rounded-paper bg-paper shadow-paper forced-colors:border forced-colors:border-[CanvasText]">
      {tasks.map((task) => (
        // The whole row opens the task (the title link stretches over it); the
        // report link sits above that layer so it stays its own target.
        <li
          key={task.id}
          className="relative flex flex-wrap items-start justify-between gap-x-5 gap-y-2 px-4 py-4 transition-colors first:rounded-t-paper last:rounded-b-paper has-[a:hover]:bg-paper-tint sm:px-6"
        >
          <div className="min-w-0 flex-1 basis-48">
            <Link
              href={`/roadmap/items/${itemId}/tasks/${task.id}`}
              className="quiet-link inline-block rounded text-body font-semibold wrap-anywhere after:absolute after:inset-0 after:rounded-[inherit]"
            >
              {task.title}
            </Link>
            <p className="mt-1 text-sm text-ink-2 tabular-nums">
              {TASK_TYPE_LABELS[task.type]} · {task.estMinutes} min{task.required ? "" : " · Optional"}
              {/* Only open tasks: completions from before Phase 6 earned no XP (no backfill). */}
              {task.status === "TODO" || task.status === "IN_PROGRESS" ? (
                <> · <span className="font-semibold text-amber-ink">+{task.xp} XP</span></>
              ) : null}
            </p>
            {task.reason ? <p className="mt-1 max-w-[68ch] leading-relaxed wrap-anywhere text-ink-2">{task.reason}</p> : null}
            {task.interviewId ? (
              <Link href={`/interviews/${task.interviewId}`} className="quiet-link relative z-10 mt-1 inline-flex min-h-11 items-center text-sm">
                Open the interview report
              </Link>
            ) : null}
          </div>
          <TaskStatusChip status={task.status} />
        </li>
      ))}
    </ol>
  );
}
