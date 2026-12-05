import {
  ArrowRight02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Link01Icon,
  LockIcon,
  PlayCircleIcon,
} from "@hugeicons/core-free-icons";
import Link from "next/link";

import type { ItemStatus } from "@/generated/prisma/enums";
import { Icon } from "@/components/ui/icon";
import type { RoadmapItemView, RoadmapView } from "@/modules/roadmap/types";

import { ITEM_STATUS_LABELS, LEVEL_LABELS, hoursText } from "./labels";

/*
 * A roadmap's phases, in order, and the items inside each. Every item is a
 * paper sheet with its focus and dependencies.
 */

const STATUS_STYLES: Record<ItemStatus, { icon: typeof LockIcon; className: string }> = {
  AVAILABLE: { icon: ArrowRight02Icon, className: "bg-mint-wash text-pine-ink" },
  IN_PROGRESS: { icon: PlayCircleIcon, className: "bg-amber-wash text-amber-ink" },
  COMPLETED: { icon: CheckmarkCircle02Icon, className: "bg-pine text-paper" },
  LOCKED: { icon: LockIcon, className: "bg-sunken text-ink-2" },
  SKIPPED: { icon: Cancel01Icon, className: "bg-sunken text-ink-3" },
};

export function RoadmapPhases({ phases }: { phases: RoadmapView["phases"] }) {
  return (
    <ol className="flex flex-col gap-12">
      {phases.map((phase, index) => (
        <li key={phase.index}>
          <section aria-labelledby={`phase-${phase.index}`}>
            <h2 id={`phase-${phase.index}`} className="text-[clamp(1.375rem,2.4vw,1.75rem)] leading-tight font-bold tracking-[-0.02em] text-ink">
              <span className="text-ink-3 tabular-nums">Phase {index + 1}. </span>
              {phase.title}
            </h2>
            {phase.summary ? <p className="mt-2 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">{phase.summary}</p> : null}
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
  const status = STATUS_STYLES[item.status];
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
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-[14px] font-bold text-ink-2 tabular-nums"
          >
            {position}
          </span>
          <div className="min-w-0">
            <h3 className={`text-[18px] leading-snug font-bold break-words ${done ? "text-ink-2" : "text-ink"}`}>
              {locked ? item.module.title : (
                <Link href={`/roadmap/items/${item.id}`} className="quiet-link">
                  {item.module.title}
                </Link>
              )}
            </h3>
            <p className="mt-0.5 text-[14px] text-ink-3 tabular-nums">
              {meta.join(" · ")}
              {item.optional ? <span className="font-semibold text-ink-2"> · Optional</span> : null}
            </p>
          </div>
        </div>
        <p className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-chip px-3 text-[14px] font-semibold ${status.className}`}>
          <Icon icon={status.icon} size={16} aria-hidden="true" />
          <span className="sr-only">Status: </span>
          {ITEM_STATUS_LABELS[item.status]}
        </p>
      </div>

      <div className="mt-4 sm:pl-11">
        <p className="field-label">Why this is here</p>
        <p className="mt-1 max-w-[68ch] text-[15px] leading-relaxed text-ink">{item.why}</p>

        {item.skip.length || item.emphasise.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {item.skip.length ? <TopicList title="You can skip" topics={item.skip} /> : null}
            {item.emphasise.length ? <TopicList title="Spend extra time on" topics={item.emphasise} /> : null}
          </div>
        ) : null}

        {dependencies.length ? (
          <p className="mt-4 flex items-start gap-1.5 text-[14px] text-ink-2">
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
      <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5 text-[15px] leading-relaxed text-ink-2 marker:text-ink-3">
        {topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
    </div>
  );
}
