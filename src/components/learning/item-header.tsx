import type { ReactNode } from "react";

import { HEADLINE } from "@/components/app/app-shell";
import { ProgressBar } from "@/components/gamification/pills";
import { hoursText } from "@/components/roadmap/labels";
import type { ItemView } from "@/modules/learning/types";

import { ItemStatusChip } from "./status-chip";

export function ItemHeader({ item }: { item: ItemView }) {
  const details = [
    `Phase ${item.phase + 1}${item.phaseTitle ? ` · ${item.phaseTitle}` : ""}`,
    item.estHours != null ? `About ${hoursText(item.estHours)}` : null,
    item.optional ? "Optional" : null,
  ].filter(Boolean);

  return (
    <header className="flex flex-col gap-6">
      <div>
        <h1 className={`${HEADLINE} wrap-anywhere`}>{item.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <ItemStatusChip status={item.status} />
          <p className="text-sm text-ink-2">{details.join(" · ")}</p>
        </div>
      </div>
      <div className="border-t border-line pt-5">
        <h2 className="text-lede font-bold text-ink">Why this is here</h2>
        <p className="mt-1 max-w-[68ch] leading-relaxed wrap-anywhere text-ink-2">{item.why}</p>
        {item.emphasise.length || item.skip.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FocusTopics title="Spend extra time on" topics={item.emphasise} />
            <FocusTopics title="You can skip" topics={item.skip} />
          </div>
        ) : null}
      </div>
    </header>
  );
}

function FocusTopics({ title, topics }: { title: string; topics: string[] }) {
  if (!topics.length) return null;
  return (
    <div className="min-w-0">
      <h3 className="field-label">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 wrap-anywhere text-ink-2 marker:text-ink-3">
        {topics.map((topic, index) => <li key={index}>{topic}</li>)}
      </ul>
    </div>
  );
}

/**
 * The item page's side rail: how far through the required tasks you are and
 * the item's facts, so the wide screen carries the overview while the main
 * column holds the work. Clay, because it's a summary you act from.
 */
export function ItemFacts({ item, children }: { item: ItemView; children?: ReactNode }) {
  const required = item.tasks.filter((task) => task.required);
  const done = required.filter((task) => task.status === "COMPLETED").length;
  const minutesLeft = required
    .filter((task) => task.status === "TODO" || task.status === "IN_PROGRESS")
    .reduce((sum, task) => sum + task.estMinutes, 0);
  const facts = [
    { term: "Phase", value: `${item.phase + 1}${item.phaseTitle ? ` · ${item.phaseTitle}` : ""}` },
    { term: "Estimated", value: item.estHours != null ? `About ${hoursText(item.estHours)}` : "Not estimated" },
    { term: "Required", value: item.optional ? "No, optional" : "Yes" },
  ];

  return (
    <section
      aria-labelledby="item-facts"
      className="rounded-card bg-raised p-6 shadow-clay-2 forced-colors:border forced-colors:border-[CanvasText]"
    >
      <h2 id="item-facts" className="text-lede leading-tight font-bold text-ink">About this item</h2>
      {required.length ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="flex items-baseline justify-between gap-3 text-ui font-semibold text-ink tabular-nums">
            <span>
              {done} of {required.length} required {required.length === 1 ? "task" : "tasks"}
            </span>
            {minutesLeft ? <span className="text-meta font-medium text-ink-2">{minutesLeft} min left</span> : null}
          </p>
          <ProgressBar
            value={done}
            max={required.length}
            label="Required tasks done"
            valueText={`${done} of ${required.length} required tasks done`}
          />
        </div>
      ) : null}
      <dl className="mt-4 flex flex-col">
        {facts.map((fact) => (
          <div key={fact.term} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5">
            <dt className="text-ui text-ink-2">{fact.term}</dt>
            <dd className="text-right text-ui font-semibold break-words text-ink">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {children ? <div className="mt-2 border-t border-line pt-4">{children}</div> : null}
    </section>
  );
}
