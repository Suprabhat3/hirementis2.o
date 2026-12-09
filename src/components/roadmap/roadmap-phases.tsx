import { Link01Icon } from "@hugeicons/core-free-icons";
import Link from "next/link";

import { ItemStatusChip } from "@/components/learning/status-chip";
import { Icon } from "@/components/ui/icon";
import type { RoadmapItemView, RoadmapView } from "@/modules/roadmap/types";

import { LEVEL_LABELS, hoursText } from "./labels";

/*
 * A roadmap's phases, in order, and the items inside each. Every item is a
 * paper sheet with its focus and dependencies.
 */

export function RoadmapPhases({ phases }: { phases: RoadmapView["phases"] }) {
  return (
    <ol className="flex flex-col gap-12">
      {phases.map((phase, index) => (
        <li key={phase.index}>
          <section aria-labelledby={`phase-${phase.index}`}>
            <h2 id={`phase-${phase.index}`} className="text-[clamp(1.375rem,2.4vw,1.75rem)] leading-tight font-bold tracking-[-0.02em] break-words text-ink">
              <span className="text-ink-3 tabular-nums">Phase {index + 1}. </span>
              {phase.title}
            </h2>
            {phase.summary ? <p className="mt-2 max-w-[64ch] text-body leading-relaxed text-ink-2">{phase.summary}</p> : null}
            <ol className="mt-5 flex flex-col gap-4">
              {phase.items.map((item, position) => (
                <Item key={item.id} item={item} position={position + 1} />
              ))}
            </ol>
          </section>
        </li>
      ))}
    </ol>
  );
}

function Item({ item, position }: { item: RoadmapItemView; position: number }) {
  const done = item.status === "COMPLETED" || item.status === "SKIPPED";
  const locked = item.status === "LOCKED";
  const dependencies = locked ? item.waitingOn : item.dependsOn;
  const meta = [LEVEL_LABELS[item.module.level], item.estHours != null ? `About ${hoursText(item.estHours)}` : null].filter(Boolean);

  return (
    <li className="rounded-paper bg-paper p-5 shadow-paper sm:p-7 forced-colors:border forced-colors:border-[CanvasText]">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-meta font-bold text-ink-2 tabular-nums"
          >
            {position}
          </span>
          <div className="min-w-0">
            <h3 className={`text-lede leading-snug font-bold break-words ${done ? "text-ink-2" : "text-ink"}`}>
              {locked ? item.module.title : (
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
        </div>
        <ItemStatusChip status={item.status} />
      </div>

      <div className="mt-4 sm:pl-11">
        <p className="field-label">Why this is here</p>
        <p className="mt-1 max-w-[68ch] text-ui leading-relaxed text-ink">{item.why}</p>

        {item.skip.length || item.emphasise.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {item.skip.length ? <TopicList title="You can skip" topics={item.skip} /> : null}
            {item.emphasise.length ? <TopicList title="Spend extra time on" topics={item.emphasise} /> : null}
          </div>
        ) : null}

        {dependencies.length ? (
          <p className="mt-4 flex items-start gap-1.5 text-meta text-ink-2">
            <Icon icon={Link01Icon} size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
            <span>
              <span className="font-semibold text-ink">{locked ? "Waiting on" : "Comes after"}</span>{" "}
              {dependencies.join(", ")}
            </span>
          </p>
        ) : null}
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
