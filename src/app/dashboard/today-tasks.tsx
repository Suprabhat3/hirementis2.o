import Link from "next/link";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";

import { Illustration } from "@/components/art/illustration";
import { Icon } from "@/components/ui/icon";
import type { Session } from "@/modules/roadmap/schedule";

export function sessionHref(item: Session) {
  return `/roadmap/items/${item.itemId}` + (item.taskId ? `/tasks/${item.taskId}` : "");
}

export function TodayTasks({
  sessions,
  phase,
  upcoming,
}: {
  sessions: Session[];
  phase: string | null;
  upcoming?: Session;
}) {
  const remaining = sessions.filter((s) => !s.done && !s.locked);
  const done = sessions.filter((s) => s.done).length;
  const next = remaining[0];
  const minutes = remaining.reduce((sum, s) => sum + s.minutes, 0);
  return (
    <section aria-label="Today’s plan" className="rounded-card bg-paper shadow-paper forced-colors:border">
      <div className="flex items-center justify-between gap-4 rounded-t-card bg-pine p-6 text-white sm:p-8">
        <div className="min-w-0 space-y-3">
          <p className="text-ui font-semibold text-on-pine-muted wrap-anywhere">Today’s plan{phase && ` · ${phase}`}</p>
          <h2 className="text-title font-bold leading-tight wrap-anywhere">
            {next?.title ?? (done ? "You’re done for today" : "Check your next milestone")}
          </h2>
          {next ? (
            <p>
              About {minutes} min left today · {done} of {done + remaining.length} done
            </p>
          ) : (
            <p className="wrap-anywhere">
              {upcoming ? `Coming up · ${upcoming.title}` : "See your progress and what’s unlocked."}
            </p>
          )}
        </div>
        <Illustration name={next ? "dashboard-next-step" : "today-done"} className="hidden w-28 shrink-0 sm:block" />
      </div>
      <div className="p-5 sm:px-8 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {next && (
            <Link className="btn btn-pine" href={sessionHref(next)}>
              {next.taskId ? "Continue learning" : "Open module"}
              <Icon icon={ArrowRight02Icon} />
            </Link>
          )}
          <Link href="/roadmap" className="quiet-link inline-flex min-h-11 items-center">
            View full plan
          </Link>
        </div>
        {sessions.length > 0 && (
          <details className="mt-4 border-t border-line pt-2" open={sessions.length > 1 && sessions.length <= 4}>
            <summary className="py-2 font-semibold text-pine-ink cursor-pointer">
              Today’s agenda · {sessions.length}
            </summary>
            <ol className="divide-y divide-line">
              {sessions.map((item, i) => {
                const row = (
                  <>
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block text-meta font-semibold text-pine-ink">
                        {item.done ? "Done" : item.locked ? "Locked" : item === next ? "Up next" : "Later"}
                        {!item.taskId && " · Module estimate"}
                      </span>
                      {item.title}
                    </span>
                    <span className="shrink-0 text-ui tabular-nums text-ink-2">{item.minutes} min</span>
                  </>
                );
                return (
                  <li key={i}>
                    {item.locked ? (
                      <div className="flex items-center justify-between gap-3 py-3">{row}</div>
                    ) : (
                      <Link
                        className="flex items-center justify-between gap-3 py-3 hover:underline"
                        href={sessionHref(item)}
                      >
                        {row}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </details>
        )}
      </div>
    </section>
  );
}
