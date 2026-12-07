import Link from "next/link";

export function InterviewSuggestion({ itemId, title, creditLine, canStart, suggested = false }: {
  itemId: string; title: string; creditLine: string; canStart: boolean; suggested?: boolean;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-paper bg-paper p-5 sm:p-6">
      <div className="min-w-0">
        {suggested ? <p className="mb-1 text-sm font-semibold text-pine-ink">Suggested interview</p> : null}
        <h2 className="wrap-anywhere text-lg font-bold text-ink">Practice a topic interview on {title}</h2>
        <p className="mt-1 text-sm text-ink-2">{creditLine}</p>
      </div>
      {canStart ? <Link className="btn btn-clay" href={`/interviews/new?item=${encodeURIComponent(itemId)}`}>Choose length</Link> : null}
    </section>
  );
}
