import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import { TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/components/learning/task-list";
import { Icon } from "@/components/ui/icon";
import type { TodayView } from "@/modules/learning/queries";

/** "Today": what to do next on the active roadmap (PHASE_6_PLAN § 5.1). */
export function TodayTasks({ today }: { today: TodayView }) {
  return (
    <section aria-labelledby="today-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="today-title" className="text-title leading-tight font-bold text-ink">Up next</h2>
        <Link className="quiet-link inline-flex min-h-11 items-center" href="/roadmap">Today’s plan</Link>
      </div>
      <TodayBody today={today} />
    </section>
  );
}

function TodayBody({ today }: { today: TodayView }) {
  switch (today.kind) {
    case "tasks":
      return (
        <ol className="divide-y divide-line rounded-paper bg-paper shadow-paper forced-colors:border forced-colors:border-[CanvasText]">
          {today.tasks.map((task) => (
            // The title link stretches over the row, so the whole row opens the task.
            <li
              key={task.id}
              className="relative flex flex-wrap items-start justify-between gap-x-5 gap-y-2 px-4 py-4 transition-colors first:rounded-t-paper last:rounded-b-paper has-[a:hover]:bg-paper-tint sm:px-6"
            >
              <div className="min-w-0 flex-1 basis-56">
                <Link
                  href={`/roadmap/items/${task.itemId}/tasks/${task.id}`}
                  className="quiet-link inline-block rounded text-body font-semibold wrap-anywhere after:absolute after:inset-0 after:rounded-[inherit]"
                >
                  {task.title}
                </Link>
                <p className="mt-1 text-label font-medium text-ink-2 wrap-anywhere">
                  {task.itemTitle} · {TASK_TYPE_LABELS[task.type]} · about {task.estMinutes} min
                </p>
              </div>
              <p className="shrink-0 text-label font-semibold text-ink-2 tabular-nums">
                {task.status === "IN_PROGRESS" ? `${TASK_STATUS_LABELS.IN_PROGRESS} · ` : ""}
                <span className="text-amber-ink">+{task.xp} XP</span>
              </p>
            </li>
          ))}
        </ol>
      );
    case "start":
      return (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-paper bg-paper p-5 shadow-paper sm:p-6 forced-colors:border forced-colors:border-[CanvasText]">
          <Illustration name="dashboard-next-step" className="hidden w-28 shrink-0 sm:block" />
          <div className="min-w-0 flex-1 basis-52">
            <h3 className="text-lede font-bold wrap-anywhere text-ink">{today.item.title}</h3>
            <p className="mt-1 text-label font-medium text-ink-2 tabular-nums">
              Next on your roadmap
              {today.item.estHours ? ` · about ${Math.round(today.item.estHours * 10) / 10} hours` : ""}
            </p>
          </div>
          <Link href={`/roadmap/items/${today.item.id}`} className="btn btn-pine">
            Open this item
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
        </div>
      );
    case "waiting":
      return (
        <div className="flex flex-col items-start gap-4 rounded-paper bg-paper p-5 shadow-paper sm:flex-row sm:items-center sm:p-6 forced-colors:border forced-colors:border-[CanvasText]">
          <Illustration name="item-locked" className="w-28 shrink-0" />
          <p className="text-ink-2">
            Nothing is open right now. The next items unlock when the ones they depend on are done.{" "}
            <Link href="/roadmap" className="quiet-link">Open my roadmap</Link>
          </p>
        </div>
      );
    case "done":
      return (
        <div className="flex flex-col items-start gap-4 rounded-paper bg-mint-wash p-5 sm:flex-row sm:items-center sm:p-6">
          <Illustration name="today-done" className="w-28 shrink-0" />
          <p className="font-semibold text-pine-ink">You’ve finished every item on this roadmap.</p>
        </div>
      );
  }
}
