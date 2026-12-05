import { hoursText, ITEM_STATUS_LABELS } from "@/components/roadmap/labels";
import type { ItemView } from "@/modules/learning/types";

export function ItemHeader({ item }: { item: ItemView }) {
  const details = [
    `Phase ${item.phase + 1}${item.phaseTitle ? ` · ${item.phaseTitle}` : ""}`,
    item.estHours != null ? `About ${hoursText(item.estHours)}` : null,
    item.optional ? "Optional" : null,
  ].filter(Boolean);

  return (
    <header className="flex flex-col gap-6">
      <div>
        <h1 className="text-[clamp(2rem,4vw,3rem)] leading-[1.05] font-bold tracking-[-0.03em] wrap-anywhere text-ink">{item.title}</h1>
        <p className="mt-2 text-sm text-ink-2">{details.join(" · ")}</p>
        <p className="mt-3 inline-flex rounded-chip bg-sunken px-3 py-1.5 text-sm font-semibold text-ink-2">
          {ITEM_STATUS_LABELS[item.status]}
        </p>
      </div>
      <div className="border-t border-line pt-5">
        <h2 className="text-lg font-bold text-ink">Why this is here</h2>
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
