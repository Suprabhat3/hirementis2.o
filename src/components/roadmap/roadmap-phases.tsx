import { Link01Icon, LockIcon, CheckmarkCircle02Icon, PlayCircleIcon } from "@hugeicons/core-free-icons";
import Link from "next/link";

import { ItemStatusChip } from "@/components/learning/status-chip";
import { TaskProgress } from "@/components/learning/task-progress";
import { Icon } from "@/components/ui/icon";
import type { RoadmapItemView, RoadmapView } from "@/modules/roadmap/types";

import { LEVEL_LABELS, hoursText } from "./labels";

export function RoadmapPhases({ phases, current }: { phases: RoadmapView["phases"]; current?: string }) {
  return (
    <ol className="flex flex-col gap-10">
      {phases.map((phase, index) => (
        <li key={phase.index}>
          <section aria-labelledby={`phase-${phase.index}`}>
            <h2
              id={`phase-${phase.index}`}
              className="text-[clamp(1.375rem,2.4vw,1.75rem)] leading-tight font-bold tracking-[-0.02em] break-words text-ink"
            >
              <span className="text-ink-3 tabular-nums">Phase {index + 1}. </span>
              {phase.title}
            </h2>
            {phase.summary ? (
              <p className="mt-2 max-w-[64ch] text-body leading-relaxed text-ink-2">{phase.summary}</p>
            ) : null}
            <ol className="mt-6">
              {phase.items.map((item, position) => (
                <Item current={item.id === current} key={item.id} item={item} position={position + 1} />
              ))}
            </ol>
          </section>
        </li>
      ))}
    </ol>
  );
}

function Item({ item, position, current }: { current: boolean; item: RoadmapItemView; position: number }) {
  const done = item.status === "COMPLETED" || item.status === "SKIPPED";
  const locked = item.status === "LOCKED";
  const dependencies = locked ? item.waitingOn : item.dependsOn;
  const meta = [
    LEVEL_LABELS[item.module.level],
    item.estHours != null ? `About ${hoursText(item.estHours)}` : null,
  ].filter(Boolean);

  const required = item.tasks.filter((t) => t.required);
  const count = required.filter((t) => t.status === "COMPLETED").length;
  return (
    <li
      aria-current={current ? "step" : undefined}
      className="group relative grid grid-cols-[40px_minmax(0,1fr)] gap-3 pb-5 last:pb-0 sm:grid-cols-[56px_minmax(0,1fr)] sm:gap-5"
    >
      <div aria-hidden="true" className="relative flex justify-center">
        <div className="absolute top-6 -bottom-11 flex w-3 justify-center rounded-full bg-sunken shadow-clay-press group-last:hidden">
          <span className={done ? "w-1 rounded-full bg-pine" : "border-l-4 border-dotted border-line-strong"} />
        </div>
        <span
          className={`relative mt-3 grid size-10 place-items-center rounded-full font-bold sm:size-14 ${current ? "bg-pine text-white shadow-clay-pine" : done ? "bg-raised text-pine-ink shadow-clay-2" : "bg-sunken text-ink-2 shadow-clay-press"}`}
        >
          {locked || current || item.status === "COMPLETED" ? (
            <Icon size={24} icon={locked ? LockIcon : current ? PlayCircleIcon : CheckmarkCircle02Icon} />
          ) : (
            position
          )}
        </span>
      </div>
      <div
        className={`min-w-0 rounded-[26px] p-4 sm:p-6 forced-colors:border ${current ? "bg-paper shadow-paper ring-2 ring-pine" : done ? "bg-raised shadow-clay-2" : "bg-sunken shadow-clay-press"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 basis-52">
            {current && <p className="mb-1 text-meta font-bold text-pine-ink">You are here</p>}
            <h3 className={`text-lede leading-snug font-bold break-words ${done ? "text-ink-2" : "text-ink"}`}>
              {locked ? (
                item.module.title
              ) : (
                <Link href={`/roadmap/items/${item.id}`} className="quiet-link">
                  {item.module.title}
                </Link>
              )}
            </h3>
            <p className="mt-0.5 text-meta text-ink-3 tabular-nums">
              {meta.join(" · ")}
              {item.optional ? <span className="font-semibold text-ink-2"> · Optional</span> : null}
            </p>
          </div>
          <ItemStatusChip status={item.status} />
        </div>

        {required.length > 0 && (
          <div className="mt-3 text-meta text-ink-2">
            {count} of {required.length} required tasks complete
            <TaskProgress done={count} total={required.length} />
          </div>
        )}
        {locked && (
          <p className="mt-2 text-ui text-ink-2">Finish {item.waitingOn.join(", ") || "earlier modules"} to unlock.</p>
        )}
        <details className="mt-2">
          <summary className="cursor-pointer py-2 text-ui font-semibold text-pine-ink">Why this module?</summary>

          <p className="mt-1 max-w-[68ch] text-ui leading-relaxed text-ink">{item.why}</p>

          {item.skip.length || item.emphasise.length ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {item.skip.length ? <TopicList title="You can skip" topics={item.skip} /> : null}
              {item.emphasise.length ? <TopicList title="Spend extra time on" topics={item.emphasise} /> : null}
            </div>
          ) : null}

          {!locked && dependencies.length ? (
            <p className="mt-4 flex items-start gap-1.5 text-meta text-ink-2">
              <Icon icon={Link01Icon} size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
              <span>
                <span className="font-semibold text-ink">{locked ? "Waiting on" : "Comes after"}</span>{" "}
                {dependencies.join(", ")}
              </span>
            </p>
          ) : null}
        </details>
      </div>
    </li>
  );
}

function TopicList({ title, topics }: { title: string; topics: string[] }) {
  return (
    <div>
      <p className="field-label">{title}</p>
      <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5 text-ui leading-relaxed text-ink-2 marker:text-ink-3">
        {topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
    </div>
  );
}
