import type { RoadmapView } from "./types";

export type Session = {
  itemId: string;
  taskId?: string;
  title: string;
  minutes: number;
  done: boolean;
  optional: boolean;
  locked: boolean;
};

export function shift(day: string, days: number) {
  return new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10);
}

export function buildSchedule(view: RoadmapView, dayOf: (date: Date) => string, now: Date) {
  const today = dayOf(now);
  const budget = Math.max(1, Math.round(((view.goal.hoursPerWeek ?? 3.5) * 60) / 7));
  const days: Record<string, Session[]> = {};
  const items = view.phases.flatMap((phase) => phase.items);
  const queue: Session[] = [];
  const estimates: Session[] = [];

  for (const item of items) {
    const base = { itemId: item.id, locked: item.status === "LOCKED", optional: item.optional };
    for (const task of item.tasks) {
      const session = {
        ...base,
        taskId: task.id,
        title: task.title,
        minutes: task.estMinutes,
        done: task.status === "COMPLETED",
        optional: item.optional || !task.required,
      };
      if (session.done && task.completedAt) {
        (days[dayOf(task.completedAt)] ??= []).push(session);
      } else if (!session.done && task.status !== "SKIPPED" && item.status === "IN_PROGRESS" && task.required) {
        queue.push(session);
      }
    }
    if (!item.tasks.length && ["IN_PROGRESS", "AVAILABLE", "LOCKED"].includes(item.status)) {
      estimates.push({
        ...base,
        title: item.module.title,
        minutes: Math.max(1, Math.round((item.estHours ?? 1) * 60)),
        done: false,
      });
    }
  }

  // Keep real tasks intact. Split only provisional module time across days.
  let date = today;
  let used = days[today]?.reduce((sum, s) => sum + s.minutes, 0) ?? 0;
  const pending = [...queue, ...estimates.filter((s) => !s.locked), ...estimates.filter((s) => s.locked)];
  if (view.status === "ACTIVE") {
    for (const session of pending) {
      let left = session.minutes;
      while (left > 0) {
        if (used >= budget || (used && session.taskId && used + left > budget)) {
          date = shift(date, 1);
          used = 0;
        }
        const minutes = session.taskId ? left : Math.min(left, budget - used);
        (days[date] ??= []).push({ ...session, minutes });
        used += minutes;
        left -= minutes;
      }
    }
  }
  return {
    days,
    today,
    budget,
    last: date,
    target: view.goal.targetDate?.toISOString().slice(0, 10),
    current: view.status === "ACTIVE" ? pending[0]?.itemId : undefined,
  };
}
