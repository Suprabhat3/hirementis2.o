import type { ReactNode } from "react";
import type { LessonContent } from "@/lib/ai/schemas/library";
import { LessonReader } from "./lesson-reader";
import { Markdown, OutboundLink } from "./markdown";

export function LessonView({ lesson, title, children }: { lesson: LessonContent; title: string; children: ReactNode }) {
  return (
    <LessonReader
      title={title}
      intro={lesson.intro ? <Markdown headingLevel={2}>{lesson.intro}</Markdown> : null}
      sections={lesson.sections.map(({ heading, body }) => ({ heading, body: <Markdown>{body}</Markdown> }))}
      points={lesson.keyPoints}
      sources={
        lesson.sources.length ? (
          <details>
            <summary className="cursor-pointer py-3 text-ui font-semibold text-pine-ink">
              Sources ({lesson.sources.length})
            </summary>
            <ul className="list-disc space-y-2 pl-5 marker:text-ink-3">
              {lesson.sources.map((source, index) => (
                <li key={index}>
                  <OutboundLink href={source.url}>{source.title}</OutboundLink>
                </li>
              ))}
            </ul>
          </details>
        ) : null
      }
    >
      {children}
    </LessonReader>
  );
}
