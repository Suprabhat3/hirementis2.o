import type { LessonContent } from "@/lib/ai/schemas/library";

import { Markdown, OutboundLink } from "./markdown";

export function LessonView({ lesson }: { lesson: LessonContent }) {
  return (
    <article className="flex min-w-0 flex-col gap-7 rounded-paper bg-paper p-5 shadow-paper sm:p-8">
      {/* The intro sits right under the page h1; section bodies sit under their h2. */}
      {lesson.intro ? <Markdown headingLevel={2}>{lesson.intro}</Markdown> : null}
      {lesson.sections.map((section, index) => (
        <section key={index} className="min-w-0">
          <h2 className="mb-2 text-heading leading-tight font-bold wrap-anywhere text-ink">{section.heading}</h2>
          <Markdown>{section.body}</Markdown>
        </section>
      ))}
      {lesson.keyPoints.length ? (
        <section>
          <h2 className="text-heading leading-tight font-bold text-ink">Key points</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed wrap-anywhere text-ink-2 marker:text-ink-3">
            {lesson.keyPoints.map((point, index) => <li key={index}>{point}</li>)}
          </ul>
        </section>
      ) : null}
      {lesson.sources.length ? (
        <section className="border-t border-line pt-5">
          <h2 className="text-heading leading-tight font-bold text-ink">Sources</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-ink-3">
            {lesson.sources.map((source, index) => (
              <li key={index}><OutboundLink href={source.url}>{source.title}</OutboundLink></li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
