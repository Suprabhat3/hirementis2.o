/** XP, levels, streaks and reminder rules (docs/PHASE_6_PLAN.md § 3). Task XP is TASK_XP in learning/tasks.ts. */
export const XP = {
  /** Bonus when a graded task passes on its first scored attempt, as a share of its XP. */
  firstTryBonusRatio: 0.5,
  itemCompleted: 50,
  /** Streak length in days → bonus XP. */
  streakMilestones: { 3: 25, 7: 50, 30: 100 } as Readonly<Record<number, number>>,
} as const;

export const FREEZE = { xpPerFreeze: 500, maxHeld: 2 } as const;

/** Reminder at this local hour, only for streaks at least this long. */
export const STREAK_EMAIL = { localHour: 19, minStreak: 2 } as const;

/** Total XP needed to reach a level: 50·L·(L−1). L2 = 100, L3 = 300, L4 = 600, L5 = 1000. */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelForXp(xp: number): number {
  // Inverse of xpForLevel, then nudged to absorb floating point error.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2));
  while (xpForLevel(level + 1) <= xp) level += 1;
  while (level > 1 && xpForLevel(level) > xp) level -= 1;
  return level;
}
