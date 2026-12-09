import Link from "next/link";
import type { ReactNode } from "react";

import { Illustration } from "@/components/art/illustration";
import type { ArtName } from "@/components/art/manifest";
import { GapMeter } from "@/components/feedback/gap-meter";
import { Change, ScoreTag } from "@/components/feedback/score-tag";
import { type DeliveryRow, deliveryRows } from "@/modules/feedback/delivery";
import type { DoneReport } from "@/modules/feedback/queries";
import { formatScore, skillKey, verdictFor, verdictLabel } from "@/modules/feedback/scoring";
import type { Verdict } from "@/modules/feedback/config";
import { formatTime, interviewTypeLabel } from "@/modules/interviews/config";

import { AudioBar, PlaybackProvider, PlayFrom, SyncedTranscript, type TranscriptLine } from "./playback";

const verdictArt: Record<Verdict, ArtName> = {
  STRONG: "report-verdict-strong",
  LEAN_HIRE: "report-verdict-lean",
  NOT_YET: "report-verdict-not-yet",
};

const verdictStyle: Record<Verdict, string> = {
  STRONG: "bg-mint-wash text-pine-ink",
  LEAN_HIRE: "bg-sunken text-ink",
  NOT_YET: "bg-copper-wash text-copper-ink",
};

export type ReportInterview = {
  id: string;
  type: string;
  focus: string | null;
  createdAt: Date;
  connectedSec: number | null;
  audioFileId: string | null;
  turns: TranscriptLine[];
};

export function ReportView({ interview, report, timeZone, retake, hasActiveRoadmap }: {
  interview: ReportInterview;
  report: DoneReport;
  timeZone: string;
  retake: { href: string | null; creditLine: string };
  hasActiveRoadmap: boolean;
}) {
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone });
  const verdict = (report.verdict && report.verdict in verdictArt ? report.verdict : verdictFor(report.overallScore)) as Verdict;
  const title = interview.focus ?? `${interviewTypeLabel(interview.type)} interview`;
  const questions = report.items.map((item, index) => ({ id: item.questionId ?? item.id, number: index + 1 }));
  const audio = Boolean(interview.audioFileId);

  return (
    <PlaybackProvider available={audio}>
      <article className="mt-6 flex w-full min-w-0 flex-col gap-8">
        <header className="grid gap-6 rounded-card bg-raised p-6 shadow-clay-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-8">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-pine-ink">
              {interviewTypeLabel(interview.type)} interview · <time dateTime={interview.createdAt.toISOString()}>{date.format(interview.createdAt)}</time>
              {interview.connectedSec ? ` · ${formatTime(interview.connectedSec)} long` : ""}
            </p>
            <h1 className="mt-2 text-figure leading-tight font-bold tracking-tight wrap-anywhere text-ink sm:text-4xl">{title}</h1>
            <div className="mt-6 flex flex-wrap items-end gap-x-5 gap-y-3">
              <p className="leading-none text-ink">
                <span className="font-display text-6xl font-bold tracking-tight tabular-nums">{formatScore(report.overallScore)}</span>
                <span className="ml-1 text-lede leading-snug font-semibold text-ink-2">/ 10</span>
              </p>
              <div className="flex flex-col items-start gap-1.5 pb-1">
                <span className={`rounded-chip px-3 py-1 text-body font-bold forced-colors:border forced-colors:border-[CanvasText] ${verdictStyle[verdict]}`}>
                  {verdictLabel(verdict)}
                </span>
                {report.previous ? (
                  <span className="text-sm text-ink-2">
                    <Change value={report.overallScore - report.previous.overallScore} /> since {date.format(report.previous.createdAt)}
                  </span>
                ) : null}
              </div>
            </div>
            <p className="mt-5 max-w-[62ch] text-strong leading-relaxed text-ink-2">{report.summary}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              {retake.href ? <Link className="btn btn-clay" href={retake.href}>Retake this interview</Link> : null}
              <p className="text-sm text-ink-2">{retake.creditLine}</p>
            </div>
          </div>
          <div className="hidden w-40 self-center sm:block">
            <Illustration name={verdictArt[verdict]} />
          </div>
        </header>

        {audio ? <AudioBar src={`/interviews/${interview.id}/recording`} /> : (
          <p className="rounded-paper bg-paper px-5 py-4 text-sm text-ink-2">The audio recording isn’t available for this interview, but the transcript is below.</p>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-10">
            <TryNext report={report} />
            <Questions report={report} />
            {report.skills.length ? <Skills report={report} /> : null}
            {report.delivery ? <Delivery report={report} /> : null}
            <FollowUps report={report} hasActiveRoadmap={hasActiveRoadmap} />
            {report.history.length > 1 ? <History report={report} format={(value) => date.format(value)} /> : null}
          </div>
          <section aria-labelledby="transcript-title" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24">
            <h2 id="transcript-title" className="text-heading leading-snug font-bold text-ink">Transcript</h2>
            {interview.turns.length ? <SyncedTranscript lines={interview.turns} questions={questions} />
              : <p className="rounded-paper bg-paper p-5 text-ink-2">There’s no transcript for this call.</p>}
          </section>
        </div>
      </article>
    </PlaybackProvider>
  );
}

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id={id} className="text-heading leading-snug font-bold text-ink">{title}</h2>
        {intro ? <p className="mt-1 text-sm text-ink-2">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

function TryNext({ report }: { report: DoneReport }) {
  if (!report.improvements.length && !report.strengths.length) return null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {report.improvements.length ? (
        <section aria-labelledby="try-next" className="rounded-paper bg-mint-wash p-5 text-pine-ink sm:p-6 md:col-span-2">
          <h2 id="try-next" className="text-heading leading-snug font-bold">Try next time</h2>
          <ol className="mt-3 flex flex-col gap-3">
            {report.improvements.map(({ point, how }, index) => (
              <li key={index} className="leading-relaxed">
                <strong>{point}.</strong> {how}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {report.strengths.length ? (
        <section aria-labelledby="went-well" className="rounded-paper bg-paper p-5 shadow-paper sm:p-6 md:col-span-2">
          <h2 id="went-well" className="text-heading leading-snug font-bold text-ink">What went well</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-ink-2 marker:text-pine">
            {report.strengths.map((strength, index) => <li key={index}>{strength}</li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Questions({ report }: { report: DoneReport }) {
  return (
    <Section id="questions-title" title="Question by question">
      <ol className="divide-y divide-line rounded-paper bg-paper px-5 shadow-paper sm:px-8 forced-colors:border forced-colors:border-[CanvasText]">
        {report.items.map((item, index) => (
          <li key={item.id} className="flex flex-col gap-4 py-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="min-w-0 flex-1 basis-60">
                <span className="block text-sm font-semibold text-ink-3">Question {index + 1}</span>
                <span className="mt-1 block font-sans text-lede leading-snug font-semibold wrap-anywhere text-ink">{item.question}</span>
              </h3>
              <ScoreTag score={item.score} />
            </div>
            <dl className="flex flex-col gap-3 leading-relaxed">
              <div>
                <dt className="text-sm font-bold text-ink">Your answer</dt>
                <dd className="text-ink-2">{item.answerSummary}</dd>
              </div>
              <div>
                <dt className="text-sm font-bold text-ink">Feedback</dt>
                <dd className="text-ink-2">{item.comment}</dd>
              </div>
              {item.missing.length ? (
                <div>
                  <dt className="text-sm font-bold text-ink">What was missing</dt>
                  <dd>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-2 marker:text-copper">
                      {item.missing.map((point, position) => <li key={position}>{point}</li>)}
                    </ul>
                  </dd>
                </div>
              ) : null}
            </dl>
            <details className="group rounded-well bg-paper-tint px-4 py-1 open:pb-4">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-pine-ink marker:text-pine">
                <span className="ml-1">A strong answer</span>
              </summary>
              <p className="mt-1 leading-relaxed whitespace-pre-wrap text-ink-2">{item.idealAnswer}</p>
            </details>
            <div><PlayFrom ms={item.startMs} /></div>
          </li>
        ))}
      </ol>
      {report.notReached.length ? (
        <div className="rounded-paper bg-sunken/60 p-5 sm:p-6">
          <h3 className="font-sans font-bold text-ink">Not reached in this call</h3>
          <p className="mt-1 text-sm text-ink-2">These were planned but the time ran out. They aren’t scored.</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-ink-2">
            {report.notReached.map((prompt, index) => <li key={index}>{prompt}</li>)}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}

function Skills({ report }: { report: DoneReport }) {
  const before = new Map(report.previous?.skills.map((skill) => [skillKey(skill.name), skill.score]));
  return (
    <Section id="skills-title" title="Skills" intro="These scores update your skill profile, which shapes your roadmap and next interviews.">
      <ul className="divide-y divide-line rounded-paper bg-paper px-5 shadow-paper sm:px-8 forced-colors:border forced-colors:border-[CanvasText]">
        {report.skills.map((skill) => {
          const previous = before.get(skillKey(skill.name));
          return (
            <li key={skill.name} className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold wrap-anywhere text-ink">{skill.name}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{skill.evidence}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <ScoreTag score={skill.score} />
                {previous !== undefined ? <span className="text-sm text-ink-2"><Change value={skill.score - previous} /> vs last time</span> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Delivery({ report }: { report: DoneReport }) {
  const rows = deliveryRows(report.delivery!);
  const before = new Map<DeliveryRow["key"], DeliveryRow>(
    report.previous?.delivery ? deliveryRows(report.previous.delivery).map((row) => [row.key, row]) : [],
  );
  return (
    <Section id="delivery-title" title="Delivery" intro="Measured from your transcript’s timing and words. Your camera isn’t analysed.">
      <ul className="divide-y divide-line rounded-paper bg-paper px-5 shadow-paper sm:px-8 forced-colors:border forced-colors:border-[CanvasText]">
        {rows.map((row) => {
          const previous = before.get(row.key);
          return (
            <li key={row.key} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(160px,40%)] sm:items-center">
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold text-ink">{row.label}</span>
                  <span className={`text-sm font-bold ${row.good ? "text-pine-ink" : "text-copper-ink"}`}>{row.word}</span>
                </p>
                <p className="text-sm text-ink-2 tabular-nums">
                  {row.value}{previous ? ` · last time ${previous.short}` : ""}
                </p>
                {row.detail ? <p className="text-sm text-ink-2">{row.detail}</p> : null}
              </div>
              <GapMeter fill={row.fill} target={row.target} good={row.good} />
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function FollowUps({ report, hasActiveRoadmap }: { report: DoneReport; hasActiveRoadmap: boolean }) {
  if (!report.followUps.length) {
    return hasActiveRoadmap ? null : (
      <Section id="followups-title" title="Follow-up practice">
        <p className="rounded-paper bg-paper p-5 text-ink-2 shadow-paper">
          Start a roadmap and future interviews will add practice tasks for what they find. <Link className="quiet-link" href="/roadmap/new">Create my roadmap</Link>
        </p>
      </Section>
    );
  }
  return (
    <Section id="followups-title" title="Added to your roadmap" intro={`Optional practice for your weakest answers, in ${report.followUps[0].itemTitle}. They earn XP and don’t use credits.`}>
      <ul className="divide-y divide-line rounded-paper bg-paper px-5 shadow-paper sm:px-8">
        {report.followUps.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <Link className="quiet-link min-w-0 flex-1 basis-56 font-semibold wrap-anywhere" href={`/roadmap/items/${task.itemId}/tasks/${task.id}`}>{task.title}</Link>
            <span className={`rounded-chip px-3 py-1 text-sm font-semibold ${task.status === "COMPLETED" ? "bg-mint-wash text-pine-ink" : "bg-sunken text-ink-2"}`}>
              {task.status === "COMPLETED" ? "Done" : "To do"}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function History({ report, format }: { report: DoneReport; format: (value: Date) => string }) {
  return (
    <Section id="history-title" title="Your attempts" intro="Every report for this interview, newest first.">
      <ol className="divide-y divide-line rounded-paper bg-paper px-5 shadow-paper sm:px-8">
        {report.history.map((attempt) => (
          <li key={attempt.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-3">
            {attempt.current ? (
              <span className="font-semibold text-ink" aria-current="page">{format(attempt.createdAt)} · this report</span>
            ) : (
              <Link className="quiet-link" href={`/interviews/${attempt.id}`}>{format(attempt.createdAt)}</Link>
            )}
            <ScoreTag score={attempt.overallScore} />
          </li>
        ))}
      </ol>
    </Section>
  );
}
