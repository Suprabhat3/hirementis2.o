import type { StatsView } from "@/modules/gamification/types";

import { LevelPill, ProgressBar, StreakPill } from "./pills";

/** Dashboard stats row: streak, level, progress to the next level, and today's goal (PHASE_6_PLAN § 5.1). */
export function StatsStrip({ stats }: { stats: StatsView }) {
  const intoLevel = stats.totalXp - stats.levelFloor;
  const levelSpan = stats.nextLevelAt - stats.levelFloor;
  const toGo = stats.nextLevelAt - stats.totalXp;
  return (
    <section aria-label="Your progress" className="flex flex-col gap-4 rounded-card bg-raised p-5 shadow-clay-1 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <StreakPill streak={stats.streak} freezes={stats.freezes} />
        <LevelPill level={stats.level} />
        <p className={`text-[15px] font-semibold ${stats.todayDone ? "text-pine-ink" : "text-ink-2"}`}>
          {stats.todayDone
            ? "Today: done"
            : stats.streak
              ? `Today: finish 1 task to keep your ${stats.streak}-day streak`
              : "Today: finish 1 task to start a streak"}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] font-semibold text-ink-2 tabular-nums">
          <span>{stats.totalXp.toLocaleString("en-US")} XP</span>
          <span>{toGo.toLocaleString("en-US")} XP to level {stats.level + 1}</span>
        </div>
        <ProgressBar
          value={intoLevel}
          max={levelSpan}
          label={`Progress to level ${stats.level + 1}`}
          valueText={`${intoLevel} of ${levelSpan} XP`}
        />
      </div>
    </section>
  );
}
