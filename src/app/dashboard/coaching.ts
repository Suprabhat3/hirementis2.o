export type ReviewCard = {
  id: string;
  due: string;
  kind: "Quiz" | "Flashcard";
  prompt: string;
  answer: string;
  explanation?: string;
};

export type Memory = { due: string; streak: number };

export function nextReview(today: string, previous: number, recalled: boolean): Memory {
  const streak = recalled ? Math.min(3, previous + 1) : 0;
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() + [1, 3, 7, 14][streak]);
  return { due: date.toISOString().slice(0, 10), streak };
}

export function queueFor(cards: ReviewCard[], memory: Map<string, Memory>, today: string) {
  return cards
    .map((card) => ({ ...card, due: memory.get(card.id)?.due ?? card.due }))
    .sort((a, b) => a.due.localeCompare(b.due))
    .filter((card) => card.due <= today);
}

type Skill = { name: string; score: number; evidence: string };
type Report = { id: string; day: string; skills: Skill[] };

// Reports arrive newest first. Compare only consecutive observations of the same skill.
export function skillTrend(reports: Report[]) {
  const latest = new Map<string, Skill & { id: string; day: string; change?: number }>();
  for (const report of reports) {
    for (const skill of report.skills) {
      const key = skill.name.trim().toLowerCase();
      if (!key) continue;
      const seen = latest.get(key);
      if (!seen) latest.set(key, { ...skill, id: report.id, day: report.day });
      else if (seen.id !== report.id && seen.change === undefined)
        seen.change = Math.round((seen.score - skill.score) * 10) / 10;
    }
  }
  return [...latest.values()].sort((a, b) => a.score - b.score);
}

export function activity(days: string[], tasks: string[], calls: string[]) {
  return days.map((day) => ({
    day,
    tasks: tasks.filter((d) => d === day).length,
    calls: calls.filter((d) => d === day).length,
  }));
}
