import "server-only";

import type { Prisma } from "@/generated/prisma/client";

import { XP } from "./config";

/** A calendar day in the user's timezone, as "YYYY-MM-DD". */
export type LocalDay = string;

const dayFormats = new Map<string, Intl.DateTimeFormat>();

function dayFormat(timeZone: string): Intl.DateTimeFormat {
  const cached = dayFormats.get(timeZone);
  if (cached) return cached;
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  } catch {
    // An unknown zone (shouldn't happen: saveTimezone validates) falls back to UTC.
    format = dayFormat("UTC");
  }
  dayFormats.set(timeZone, format);
  return format;
}

function localParts(now: Date, timeZone: string) {
  const parts = Object.fromEntries(dayFormat(timeZone).formatToParts(now).map((part) => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
}

export function localDay(now: Date, timeZone: string): LocalDay {
  return localParts(now, timeZone).day;
}

export function localHour(now: Date, timeZone: string): number {
  return localParts(now, timeZone).hour;
}

export function addDays(day: LocalDay, days: number): LocalDay {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A `@db.Date` column value. Prisma reads and writes these as UTC midnight. */
export function dayToDate(day: LocalDay): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function dateToDay(date: Date | null): LocalDay | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

export function isValidTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

type StreakState = {
  currentStreak: number;
  streakStartedOn: Date | null;
  lastActiveDate: Date | null;
  streakFreezes: number;
};

/** The streak to show: one whose last active day is before yesterday is already broken. */
export function visibleStreak(stats: Pick<StreakState, "currentStreak" | "lastActiveDate"> | null, today: LocalDay): number {
  const last = dateToDay(stats?.lastActiveDate ?? null);
  return stats && last && last >= addDays(today, -1) ? stats.currentStreak : 0;
}

/**
 * A completed task on `today`: extends, keeps or restarts the streak.
 * Returns the new fields and a milestone award when one is reached.
 */
export function extendStreak(stats: StreakState, today: LocalDay) {
  const last = dateToDay(stats.lastActiveDate);
  // Already counted today (or later, after a timezone change westward).
  if (last && last >= today) return null;
  const continues = last === addDays(today, -1) && stats.currentStreak > 0;
  const currentStreak = continues ? stats.currentStreak + 1 : 1;
  const startedOn = continues && stats.streakStartedOn ? dateToDay(stats.streakStartedOn)! : today;
  const bonus = XP.streakMilestones[currentStreak];
  return {
    data: { currentStreak, streakStartedOn: dayToDate(startedOn), lastActiveDate: dayToDate(today) },
    milestone: bonus ? { reason: "STREAK_MILESTONE" as const, refId: `${currentStreak}:${startedOn}`, amount: bonus } : null,
  };
}

/**
 * Settles days missed since the last activity (docs/PHASE_6_PLAN.md § 4.2). Each
 * fully missed day uses a freeze, which covers that day without adding to the
 * streak; when freezes run out the streak ends. Safe to run any number of times.
 */
export function settleMissedDays(stats: StreakState, today: LocalDay) {
  const yesterday = addDays(today, -1);
  let last = dateToDay(stats.lastActiveDate);
  if (!stats.currentStreak || !last || last >= yesterday) return null;
  let freezes = stats.streakFreezes;
  while (last < yesterday && freezes > 0) {
    last = addDays(last, 1);
    freezes -= 1;
  }
  if (last < yesterday) {
    return { currentStreak: 0, streakStartedOn: null, streakFreezes: freezes, lastActiveDate: dayToDate(last) };
  }
  return { streakFreezes: freezes, lastActiveDate: dayToDate(last) };
}

/** Creates the user's stats row if needed and locks it for the rest of the transaction. */
export async function lockUserStats(tx: Prisma.TransactionClient, userId: string) {
  await tx.$executeRaw`
    INSERT INTO "UserStats" ("userId", "updatedAt") VALUES (${userId}, CURRENT_TIMESTAMP)
    ON CONFLICT ("userId") DO NOTHING
  `;
  await tx.$queryRaw`SELECT "userId" FROM "UserStats" WHERE "userId" = ${userId} FOR UPDATE`;
  return tx.userStats.findUniqueOrThrow({ where: { userId } });
}
