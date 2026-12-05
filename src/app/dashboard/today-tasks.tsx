import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/components/learning/task-list";
import { Icon } from "@/components/ui/icon";
import type { TodayView } from "@/modules/learning/queries";

/** "Today": what to do next on the active roadmap (PHASE_6_PLAN § 5.1). */
export function TodayTasks({ today }: { today: TodayView }) {
  return (
    <section aria-labelledby="today-title" className="flex flex-col gap-3">
      <h2 id="today-title" className="text-2xl leading-tight font-bold text-ink">Today</h2>
      <TodayBody today={today} />
    </section>
  );
}

function TodayBody({ today }: { today: TodayView }) {
  switch (today.kind) {
    case "tasks":
      return (
        <ol className="divide-y divide-line rounded-paper bg-paper px-4 shadow-paper sm:px-6 forced-colors:border forced-colors:border-[CanvasText]">
          {today.tasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-56">
                <Link
                  href={`/roadmap/items/${task.itemId}/tasks/${task.id}`}
                  className="quiet-link inline-block rounded text-base font-semibold wrap-anywhere"
                >
                  {task.title}
                </Link>
                <p className="mt-1 text-[13px] font-medium text-ink-2 wrap-anywhere">
                  {task.itemTitle} · {TASK_TYPE_LABELS[task.type]} · about {task.estMinutes} min
                </p>
              </div>
              <p className="shrink-0 text-[13px] font-semibold text-ink-2 tabular-nums">
                {task.status === "IN_PROGRESS" ? `${TASK_STATUS_LABELS.IN_PROGRESS} · ` : ""}
                <span className="text-amber-ink">+{task.xp} XP</span>
              </p>
            </li>
          ))}
        </ol>
      );
    case "start":
      return (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-paper bg-paper p-5 shadow-paper sm:p-6">
          <div className="min-w-0">
            <p className="field-label">Up next</p>
            <p className="mt-1 text-lg font-bold wrap-anywhere text-ink">{today.item.title}</p>
            {today.item.estHours ? (
              <p className="mt-1 text-[13px] font-medium text-ink-2 tabular-nums">About {Math.round(today.item.estHours * 10) / 10} hours</p>
            ) : null}
          </div>
          <Link href={`/roadmap/items/${today.item.id}`} className="btn btn-pine">
            Open this item
            <Icon icon={ArrowRight02Icon} aria-hidden="true" />
          </Link>
        </div>
      );
    case "waiting":
      return (
        <p className="rounded-paper bg-paper p-5 text-ink-2 shadow-paper sm:p-6">
          Nothing is open right now. The next items unlock when the ones they depend on are done.{" "}
          <Link href="/roadmap" className="quiet-link">Open my roadmap</Link>
        </p>
      );
    case "done":
      return (
        <p className="rounded-paper bg-mint-wash p-5 font-semibold text-pine-ink sm:p-6">
          You’ve finished every item on this roadmap.
        </p>
      );
  }
}
