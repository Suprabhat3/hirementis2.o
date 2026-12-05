import type { XpReason } from "@/generated/prisma/enums";
import type { ProgressAward } from "@/modules/gamification/types";

import { LevelPill, StreakPill } from "./pills";

const LINE_LABEL: Record<XpReason, string> = {
  TASK_COMPLETED: "Task done",
  FIRST_TRY_BONUS: "First try",
  ITEM_COMPLETED: "Item done",
  STREAK_MILESTONE: "Streak bonus",
  INTERVIEW_COMPLETED: "Interview done",
};

/**
 * The finishing moment after a completing submission (DESIGN.md › XP toast): a
 * Clay 2 row announced once, using the earn motion. It stays with the result
 * instead of timing out.
 */
export function XpToast({ award }: { award: ProgressAward }) {
  return (
    <div role="status" className="earn flex flex-wrap items-center gap-x-4 gap-y-3 rounded-tile bg-raised px-5 py-4 shadow-clay-2">
      {award.gained ? (
        <p className="text-xl font-bold text-amber-ink tabular-nums">+{award.gained} XP</p>
      ) : null}
      {award.lines.length > 1 ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold text-ink-2 tabular-nums">
          {award.lines.map((line) => (
            <li key={line.reason}>{LINE_LABEL[line.reason]} +{line.amount}</li>
          ))}
        </ul>
      ) : null}
      {award.levelUp ? <LevelPill level={award.level} suffix="reached" earn /> : null}
      {award.streakExtended ? <StreakPill streak={award.streak} earn compact /> : null}
      {award.freezesEarned ? (
        <p className="text-[13px] font-semibold text-ink-2">
          {award.freezesEarned === 1 ? "You earned a streak freeze" : `You earned ${award.freezesEarned} streak freezes`}
        </p>
      ) : null}
    </div>
  );
}
