import Link from "next/link";
import { Change, ScoreTag } from "@/components/feedback/score-tag";
import { VERDICTS } from "@/modules/feedback/config";
import type { Session } from "@/modules/roadmap/schedule";
import type { Coach } from "./coach-data";
import { sessionHref } from "./today-tasks";

function practise(name: string) {
  return "/interviews/new?type=TECHNICAL&topic=" + encodeURIComponent(name);
}

export function Readiness({ skills }: { skills: Coach["skills"] }) {
  const strong = skills.filter((skill) => skill.score >= VERDICTS.STRONG.min);
  const focus = skills.filter((skill) => skill.score < VERDICTS.STRONG.min);
  return (
    <section className="space-y-4">
      <h2 className="text-title leading-tight font-bold">Interview readiness</h2>
      {skills.length ? (
        <>
          <p className="text-ink-2">
            Latest score per skill across up to ten recent reports for this goal. Strong starts at {VERDICTS.STRONG.min}
            /10.
          </p>
          {[
            { group: focus, title: "Practise next" },
            { group: strong, title: "Interview strengths" },
          ].map(({ group, title }) => {
            if (!group.length) return null;
            return (
              <div key={title} className="rounded-paper bg-paper px-5 py-4 shadow-paper sm:px-6">
                <h3 className="font-bold text-pine-ink">
                  {title} · {group.length}
                </h3>
                {group.map((skill, i) => (
                  <details key={skill.name} open={i === 0 && group === focus} className="mt-2 border-t border-line">
                    <summary className="cursor-pointer py-3">
                      <span className="inline-flex w-[90%] flex-wrap items-center justify-between gap-2 align-middle">
                        <strong className="min-w-0 wrap-anywhere">{skill.name}</strong>
                        <ScoreTag score={skill.score} />
                      </span>
                    </summary>
                    <p className="leading-relaxed wrap-anywhere text-ink-2">{skill.evidence}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5">
                      <Link className="quiet-link inline-flex min-h-11 items-center" href={`/interviews/${skill.id}`}>
                        Review answers
                      </Link>
                      <Link className="quiet-link inline-flex min-h-11 items-center" href={practise(skill.name)}>
                        Practise this skill
                      </Link>
                    </div>
                  </details>
                ))}
              </div>
            );
          })}
        </>
      ) : (
        <p className="rounded-paper bg-paper p-5 text-ink-2 shadow-paper">
          Complete a mock interview to see which skills are strong and where to focus.{" "}
          <Link href="/interviews" className="quiet-link">
            Explore interviews
          </Link>
        </p>
      )}
    </section>
  );
}

export function Reflection({ week, skills, next }: { week: Coach["week"]; skills: Coach["skills"]; next?: Session }) {
  const active = week.filter((d) => d.calls + d.tasks > 0).length;
  const total = week.reduce((sum, d) => sum + d.tasks, 0);
  const calls = week.reduce((sum, d) => sum + d.calls, 0);
  const gains = skills.filter((s) => s.day >= week[0].day && (s.change ?? 0) > 0).sort((a, b) => b.change! - a.change!);
  const focus = skills.find((s) => s.score < VERDICTS.STRONG.min);
  return (
    <section className="space-y-4 rounded-card bg-raised p-5 shadow-clay-2 sm:p-7">
      <h2 className="text-heading font-bold">Your last 7 days</h2>
      <p className="text-ink-2">
        {total} {total === 1 ? "task" : "tasks"} completed · {calls} mock {calls === 1 ? "interview" : "interviews"} ·{" "}
        {active} active {active === 1 ? "day" : "days"}
      </p>
      <ol className="grid grid-cols-7 gap-1">
        {week.map(({ day, tasks, calls }, i) => {
          const weekday = new Date(day).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
          const label = `${weekday} ${day}, ${tasks} tasks and ${calls} interviews`;
          return (
            <li key={day} title={label} className="flex flex-col items-center gap-2">
              <span className="sr-only">{label}</span>
              <span aria-hidden="true" className="text-meta text-ink-2">
                {weekday}
              </span>
              <span
                aria-hidden="true"
                className={`grid size-8 place-items-center rounded-full text-ui font-semibold sm:size-10 ${tasks + calls ? "bg-pine text-white" : "bg-sunken text-ink-2"} ${i === 6 ? "ring-2 ring-pine ring-offset-2" : ""}`}
              >
                {Number(day.slice(-2))}
              </span>
            </li>
          );
        })}
      </ol>
      {gains.length > 0 && (
        <div className="border-t border-line pt-4">
          <h3 className="font-bold">Up since your previous assessment</h3>
          {gains.slice(0, 3).map((s) => (
            <p key={s.name} className="mt-1 wrap-anywhere">
              {s.name} <Change value={s.change ?? 0} />
            </p>
          ))}
        </div>
      )}
      <div className="space-y-2 border-t border-line pt-4">
        <h3 className="font-bold">Focus for the next 7 days</h3>
        {next && (
          <p className="wrap-anywhere">
            Work on{" "}
            <Link href={sessionHref(next)} className="quiet-link">
              {next.title}
            </Link>
            .
          </p>
        )}
        {focus ? (
          <p className="wrap-anywhere">
            Rehearse a stronger example for{" "}
            <Link href={`/interviews/${focus.id}#questions-title`} className="quiet-link">
              {focus.name}
            </Link>
            .
          </p>
        ) : (
          <p>
            <Link href="/interviews" className="quiet-link">
              {skills.length ? "Try another mock interview" : "Set a baseline with a mock interview"}
            </Link>{" "}
            to track your skills.
          </p>
        )}
      </div>
    </section>
  );
}
