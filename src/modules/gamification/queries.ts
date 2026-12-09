import "server-only";

import { cache } from "react";

import { getDatabase } from "@/lib/db";

import { levelForXp, xpForLevel } from "./config";
import { dateToDay, localDay, visibleStreak } from "./streak";
import type { StatsView } from "./types";

/**
 * XP, level and streak for the dashboard and header. A user with no stats row
 * yet gets zeros. Cached per request (React cache) so the header and the page
 * share one query; call it as `loadStats(userId)` to share the cache entry.
 */
export const loadStats = cache(async function loadStats(userId: string, now = new Date()): Promise<StatsView> {
  const user = await getDatabase().user.findUniqueOrThrow({
    where: { id: userId },
    select: { timezone: true, stats: true },
  });
  const stats = user.stats;
  const today = localDay(now, user.timezone);
  const totalXp = stats?.totalXp ?? 0;
  const level = levelForXp(totalXp);
  return {
    totalXp,
    level,
    levelFloor: xpForLevel(level),
    nextLevelAt: xpForLevel(level + 1),
    streak: visibleStreak(stats, today),
    longestStreak: stats?.longestStreak ?? 0,
    freezes: stats?.streakFreezes ?? 0,
    todayDone: dateToDay(stats?.lastActiveDate ?? null) === today,
  };
});
