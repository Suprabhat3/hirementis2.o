import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { XpReason } from "@/generated/prisma/enums";

import { FREEZE, levelForXp } from "./config";
import { extendStreak, localDay, lockUserStats, settleMissedDays } from "./streak";
import type { ProgressAward } from "./types";

export type Award = { reason: XpReason; refId: string; amount: number };

/**
 * Records XP awards and, when `activity` is set, today's streak, in the caller's
 * transaction (docs/PHASE_6_PLAN.md § 4.1). Lock order: callers already hold the
 * roadmap and item locks; UserStats is locked after them.
 *
 * Returns what changed for the finishing moment, or null when nothing did
 * (every award was already given and the streak already counted today).
 */
export async function recordProgress(
  tx: Prisma.TransactionClient,
  userId: string,
  awards: Award[],
  { activity, now = new Date() }: { activity: boolean; now?: Date },
): Promise<ProgressAward | null> {
  const { timezone } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } });
  const stats = await lockUserStats(tx, userId);
  const today = localDay(now, timezone);

  const settled = settleMissedDays(stats, today);
  const streakState = { ...stats, ...settled };
  const extended = activity ? extendStreak(streakState, today) : null;
  const all = extended?.milestone ? [...awards, extended.milestone] : awards;

  const given = all.length
    ? await tx.xpEvent.createManyAndReturn({
        data: all.filter((award) => award.amount > 0).map((award) => ({ ...award, userId })),
        skipDuplicates: true,
        select: { reason: true, amount: true },
      })
    : [];
  const gained = given.reduce((sum, award) => sum + award.amount, 0);
  if (!gained && !extended && !settled) return null;

  const totalXp = stats.totalXp + gained;
  const level = levelForXp(totalXp);
  const earnedFreezes = Math.floor(totalXp / FREEZE.xpPerFreeze) - Math.floor(stats.totalXp / FREEZE.xpPerFreeze);
  const streakFreezes = Math.min(FREEZE.maxHeld, streakState.streakFreezes + earnedFreezes);
  const currentStreak = extended?.data.currentStreak ?? streakState.currentStreak;

  await tx.userStats.update({
    where: { userId },
    data: {
      ...settled,
      ...extended?.data,
      totalXp,
      level,
      streakFreezes,
      longestStreak: Math.max(stats.longestStreak, currentStreak),
    },
  });

  if (!gained && !extended) return null;
  return {
    gained,
    lines: given.map(({ reason, amount }) => ({ reason, amount })),
    totalXp,
    level,
    levelUp: level > stats.level,
    streak: currentStreak,
    streakExtended: Boolean(extended),
    freezesEarned: Math.max(0, streakFreezes - streakState.streakFreezes),
  };
}
