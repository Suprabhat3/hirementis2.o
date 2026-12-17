"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft02Icon,
  ArrowRight02Icon,
  CheckmarkCircle02Icon,
  CircleIcon,
  LockIcon,
  Calendar03Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/ui/icon";
import { shift, type buildSchedule, type Session } from "@/modules/roadmap/schedule";
import type { RoadmapView } from "@/modules/roadmap/types";
import { RoadmapPhases } from "./roadmap-phases";

type Schedule = ReturnType<typeof buildSchedule>;

function format(
  day: string,
  options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" },
) {
  return new Date(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

function href(s: Session) {
  return `/roadmap/items/${s.itemId}` + (s.taskId ? `/tasks/${s.taskId}` : "");
}

export function StudyPlanner({ phases, schedule }: { phases: RoadmapView["phases"]; schedule: Schedule }) {
  const { today, days, current, budget, target, last } = schedule;
  const [calendar, setCalendar] = useState(false);
  const [selected, select] = useState(today);
  const date = calendar ? selected : today;
  const entries = days[date] ?? [];
  const next = entries.find((s) => !s.done && !s.locked);
  const complete = entries.length > 0 && entries.every((s) => s.done);
  const items = phases.flatMap((p) => p.items);
  const required = items.filter((i) => !i.optional);
  const done = required.filter((i) => i.status === "COMPLETED").length;
  const moduleName = (s: Session) => items.find((i) => i.id === s.itemId)?.module.title;
  const focus = date === today && next;
  return (
    <div className="min-w-0 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-sunken p-1 shadow-clay-press">
          {["Path", "Calendar"].map((name, i) => (
            <button
              key={name}
              aria-pressed={calendar === Boolean(i)}
              onClick={() => setCalendar(Boolean(i))}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-5 text-ui font-semibold text-ink-2 hover:text-pine-ink aria-pressed:bg-raised aria-pressed:text-pine-ink aria-pressed:shadow-clay-1"
            >
              {i === 1 && <Icon icon={Calendar03Icon} size={18} />}
              {name}
            </button>
          ))}
        </div>
        <p className="text-ui font-semibold text-ink-2">
          {done} of {required.length} required modules complete
        </p>
      </div>
      {calendar && <Calendar schedule={schedule} selected={selected} select={select} />}
      <section
        aria-labelledby="day-heading"
        className="overflow-hidden rounded-card bg-paper shadow-paper forced-colors:border"
      >
        <div className="bg-pine p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-1 text-ui font-semibold text-on-pine-muted">
            <span>
              {date === today ? "Today · " : ""}
              {format(date)}
            </span>
            {entries.length > 0 && <span>{entries.reduce((sum, s) => sum + s.minutes, 0)} min planned</span>}
          </div>
          <h2 id="day-heading" aria-live="polite" className="mt-2 text-title leading-tight font-bold wrap-anywhere">
            {complete
              ? date === today
                ? "You’re done for today"
                : "Practice complete"
              : focus
                ? moduleName(focus)
                : date < today
                  ? "Practice history"
                  : "Study plan"}
          </h2>
          {focus && (
            <Link
              href={href(focus)}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-paper px-5 py-3 text-ui font-bold text-pine-ink hover:bg-mint-wash"
            >
              {focus.taskId ? "Continue practice" : "Open module"} <Icon icon={ArrowRight02Icon} size={18} />
            </Link>
          )}
        </div>
        <ul className="divide-y divide-line px-5 sm:px-7">
          {entries.map((s) => (
            <li key={s.taskId ?? s.itemId}>
              <Link
                href={href(s)}
                className="flex items-center gap-3 py-4 text-ink hover:text-pine-ink hover:underline"
              >
                <Icon
                  className="shrink-0 text-pine-ink"
                  icon={s.done ? CheckmarkCircle02Icon : s.locked ? LockIcon : CircleIcon}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className="block font-semibold">{s.title}</span>
                  <span className="text-meta text-ink-2">
                    {s.done
                      ? "Completed"
                      : s.locked
                        ? "Locked · View prerequisites"
                        : s.taskId
                          ? "Required task"
                          : "Estimated study time"}
                    {s.optional && " · Optional"}
                    {s.taskId && (!focus || focus.itemId !== s.itemId) && <> · {moduleName(s)}</>}
                  </span>
                </span>
                <span className="text-ui tabular-nums">{s.minutes} min</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-5 py-4 text-ui text-ink-2 sm:px-7">
          {!entries.length
            ? date < today
              ? "No completed tasks recorded."
              : "No practice scheduled."
            : complete
              ? "Your progress is saved."
              : entries.some((s) => !s.taskId)
                ? "Open a module and start it to see its lessons and tasks."
                : "Finish each task to check it off here. Graded tasks count when you pass."}
          {date === today && complete && days[shift(today, 1)] && (
            <button
              className="quiet-link ml-2 cursor-pointer"
              onClick={() => {
                select(shift(today, 1));
                setCalendar(true);
              }}
            >
              See tomorrow’s plan
            </button>
          )}
        </p>
      </section>
      {calendar ? (
        <p className="text-ui text-ink-2">
          About {budget} minutes a day. Unfinished work moves forward automatically. Module estimates change as tasks
          become available.
          {current && target && last > target && (
            <strong className="block text-copper-ink">
              At this pace, practice extends beyond your target of {format(target)}.
            </strong>
          )}
        </p>
      ) : (
        <RoadmapPhases phases={phases} current={current} />
      )}
    </div>
  );
}

function Calendar({
  schedule,
  selected,
  select,
}: {
  schedule: Schedule;
  selected: string;
  select: (date: string) => void;
}) {
  const { days, today, target } = schedule;
  const start = selected.slice(0, 8) + "01";
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const next = shift(start, 32).slice(0, 8) + "01";
  const count = new Date(shift(next, -1)).getUTCDate();
  return (
    <section aria-label="Study calendar" className="rounded-card bg-raised p-3 shadow-clay-2 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between">
        <h2 className="text-lede font-bold" aria-live="polite">
          {format(start, { month: "long", year: "numeric" })}
        </h2>
        <div className="flex items-center">
          <button
            className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-sunken"
            aria-label="Previous month"
            onClick={() => select(shift(start, -1).slice(0, 8) + "01")}
          >
            <Icon icon={ArrowLeft02Icon} />
          </button>
          <button className="quiet-link min-h-11 cursor-pointer" onClick={() => select(today)}>
            Today
          </button>
          <button
            className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-sunken"
            aria-label="Next month"
            onClick={() => select(next)}
          >
            <Icon icon={ArrowRight02Icon} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-meta">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span key={d} className="py-2 font-semibold text-ink-2">
            {d}
          </span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = shift(start, i);
          const list = days[day];
          const upcoming = list?.find((s) => !s.done);
          const finished = list && !upcoming;
          return (
            <button
              key={day}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              aria-label={
                format(day) +
                (list ? ", " + list.map((s) => s.title).join(", ") : "") +
                (target === day ? ", target date" : "")
              }
              aria-current={day === today ? "date" : undefined}
              aria-pressed={selected === day}
              onClick={() => select(day)}
              className="mx-px flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl hover:bg-paper aria-[current=date]:ring-2 aria-[current=date]:ring-pine aria-pressed:bg-pine aria-pressed:text-white sm:min-h-20"
            >
              <span className="font-bold">{i + 1}</span>
              {target === day ? (
                <span className="text-xs">Goal</span>
              ) : finished ? (
                <Icon icon={CheckmarkCircle02Icon} size={16} />
              ) : list ? (
                <>
                  <span className="size-1.5 rounded-full bg-current sm:hidden" />
                  <span className="hidden w-full truncate px-1 text-xs sm:block">{upcoming?.title}</span>
                </>
              ) : (
                <span className="h-3" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
