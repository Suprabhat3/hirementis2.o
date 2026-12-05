import type { XpReason } from "@/generated/prisma/enums";

/** What one completion earned, for the finishing moment on the task page. */
export type ProgressAward = {
  gained: number;
  lines: { reason: XpReason; amount: number }[];
  totalXp: number;
  level: number;
  levelUp: boolean;
  streak: number;
  streakExtended: boolean;
  freezesEarned: number;
};

/** The dashboard and header view of a user's XP, level and streak. */
export type StatsView = {
  totalXp: number;
  level: number;
  /** XP at the start of this level and at the next one. */
  levelFloor: number;
  nextLevelAt: number;
  streak: number;
  longestStreak: number;
  freezes: number;
  todayDone: boolean;
};
