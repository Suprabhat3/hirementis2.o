import "server-only";

import { StreakAtRiskEmail } from "@/emails/streak-at-risk";
import { getServerEnv } from "@/env";
import { inngest } from "@/inngest/client";
import { streakAtRisk } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { loadTodayView } from "@/modules/learning/queries";

import { STREAK_EMAIL } from "./config";
import { addDays, dateToDay, dayToDate, localDay, localHour, lockUserStats, settleMissedDays } from "./streak";
import { unsubscribeToken } from "./unsubscribe";

const BATCH = 500;

/**
 * Uses freezes for missed days or ends broken streaks. Candidates are anyone
 * whose last active day is before today in UTC, which covers every timezone;
 * each is checked against their own local day, and only real changes take a lock.
 */
async function settleAllMissedDays(now: Date) {
  const db = getDatabase();
  const cutoff = dayToDate(localDay(now, "UTC"));
  let cursor: string | undefined;
  let settled = 0;
  for (;;) {
    const rows = await db.userStats.findMany({
      where: { currentStreak: { gt: 0 }, lastActiveDate: { lt: cutoff } },
      orderBy: { userId: "asc" },
      take: BATCH,
      ...(cursor ? { cursor: { userId: cursor }, skip: 1 } : {}),
      select: {
        userId: true, currentStreak: true, streakStartedOn: true, lastActiveDate: true, streakFreezes: true,
        user: { select: { timezone: true } },
      },
    });
    for (const row of rows) {
      if (!settleMissedDays(row, localDay(now, row.user.timezone))) continue;
      const changed = await db.$transaction(async (tx) => {
        const stats = await lockUserStats(tx, row.userId);
        const data = settleMissedDays(stats, localDay(now, row.user.timezone));
        if (data) await tx.userStats.update({ where: { userId: row.userId }, data });
        return Boolean(data);
      });
      if (changed) settled += 1;
    }
    if (rows.length < BATCH) return settled;
    cursor = rows.at(-1)!.userId;
  }
}

/** Users whose streak (≥ 2) ends tonight, it's the reminder hour where they are, and who haven't been emailed today. */
async function findAtRisk(now: Date) {
  const db = getDatabase();
  const utcToday = localDay(now, "UTC");
  const due: { userId: string; day: string }[] = [];
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.userStats.findMany({
      where: {
        currentStreak: { gte: STREAK_EMAIL.minStreak },
        // Local yesterday is within a day of UTC yesterday everywhere.
        lastActiveDate: { gte: dayToDate(addDays(utcToday, -2)), lte: dayToDate(utcToday) },
        user: { streakEmails: true, emailVerified: true },
      },
      orderBy: { userId: "asc" },
      take: BATCH,
      ...(cursor ? { cursor: { userId: cursor }, skip: 1 } : {}),
      select: { userId: true, lastActiveDate: true, streakEmailedOn: true, user: { select: { timezone: true } } },
    });
    for (const row of rows) {
      const { timezone } = row.user;
      const today = localDay(now, timezone);
      if (localHour(now, timezone) !== STREAK_EMAIL.localHour) continue;
      if (dateToDay(row.lastActiveDate) !== addDays(today, -1)) continue;
      if (dateToDay(row.streakEmailedOn) === today) continue;
      due.push({ userId: row.userId, day: today });
    }
    if (rows.length < BATCH) return due;
    cursor = rows.at(-1)!.userId;
  }
}

/** `streak-evaluate`: every hour, settle missed days, then queue the evening reminders (PHASE_6_PLAN § 4.3). */
export const streakEvaluateJob = inngest.createFunction(
  { id: "streak-evaluate", triggers: [{ cron: "TZ=UTC 5 * * * *" }], retries: 2 },
  async ({ step }) => {
    const settled = await step.run("settle-missed-days", () => settleAllMissedDays(new Date()));
    const due = await step.run("find-at-risk", () => findAtRisk(new Date()));
    if (due.length) {
      await step.sendEvent(
        "queue-reminders",
        due.map((entry) => streakAtRisk.create(entry, { id: `streak-at-risk:${entry.userId}:${entry.day}` })),
      );
    }
    return { settled, queued: due.length };
  },
);

/** `streak/at-risk`: one reminder email, claimed before sending so a retry can't send it twice. */
export const streakAtRiskEmailJob = inngest.createFunction(
  {
    id: "streak-at-risk-email",
    triggers: [streakAtRisk],
    retries: 3,
    concurrency: { limit: 5 },
  },
  async ({ event, step }) => {
    const { userId, day } = event.data;
    return step.run("send-reminder", async () => {
      const db = getDatabase();
      const user = await db.user.findUnique({
        where: { id: userId },
        select: { email: true, emailVerified: true, streakEmails: true, timezone: true, stats: true },
      });
      const stats = user?.stats;
      if (!user || !stats || !user.emailVerified || !user.streakEmails) return { sent: false };
      if (localDay(new Date(), user.timezone) !== day) return { sent: false };

      const yesterday = dayToDate(addDays(day, -1));
      const { count } = await db.userStats.updateMany({
        where: {
          userId,
          currentStreak: { gte: STREAK_EMAIL.minStreak },
          lastActiveDate: yesterday,
          OR: [{ streakEmailedOn: null }, { streakEmailedOn: { not: dayToDate(day) } }],
        },
        data: { streakEmailedOn: dayToDate(day) },
      });
      if (!count) return { sent: false };

      const origin = getServerEnv().BETTER_AUTH_URL.replace(/\/$/, "");
      const roadmap = await db.roadmap.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true } });
      const today = roadmap ? await loadTodayView(userId, roadmap.id, 1) : null;
      const next = today?.kind === "tasks"
        ? { title: today.tasks[0].title, url: `${origin}/roadmap/items/${today.tasks[0].itemId}/tasks/${today.tasks[0].id}` }
        : today?.kind === "start"
          ? { title: today.item.title, url: `${origin}/roadmap/items/${today.item.id}` }
          : { title: "Open your roadmap", url: `${origin}/roadmap` };
      const unsubscribeUrl = `${origin}/unsubscribe?token=${encodeURIComponent(unsubscribeToken(userId))}`;
      const oneClickUrl = `${origin}/api/email/unsubscribe?token=${encodeURIComponent(unsubscribeToken(userId))}`;

      try {
        await sendEmail({
          to: user.email,
          subject: `Your ${stats.currentStreak}-day streak ends tonight`,
          react: StreakAtRiskEmail({ streak: stats.currentStreak, freezes: stats.streakFreezes, next, unsubscribeUrl }),
          headers: {
            "List-Unsubscribe": `<${oneClickUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        });
      } catch (error) {
        // Release the claim so the retry can send it.
        await db.userStats.updateMany({
          where: { userId, streakEmailedOn: dayToDate(day) },
          data: { streakEmailedOn: stats.streakEmailedOn },
        });
        throw error;
      }
      return { sent: true };
    });
  },
);
