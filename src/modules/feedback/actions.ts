"use server";

import { redirect } from "next/navigation";

import { inngest } from "@/inngest/client";
import { interviewReportRequested } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";
import { requireInterviewUser } from "@/modules/interviews/queries";
import { DAY_MS } from "@/modules/learning/config";

import { REPORT_NOTHING_ASKED } from "./config";

/**
 * "Try again" on a FAILED report (docs/PHASE_8_PLAN.md § 4.3). Free, because
 * the credit was already refunded, and limited to a few presses a day.
 */
export async function retryReport(sessionId: string): Promise<{ error: string } | null> {
  const user = await requireInterviewUser(`/interviews/${sessionId}`);
  const db = getDatabase();
  const report = await db.feedbackReport.findFirst({
    where: { sessionId, status: "FAILED", session: { userId: user.id, status: "COMPLETED" } },
    select: { attempts: true, retriedAt: true, error: true },
  });
  if (!report || report.error === REPORT_NOTHING_ASKED) {
    return { error: "This report can’t be written again. Refresh to see its status." };
  }
  const now = new Date();
  const today = report.retriedAt && +now - +report.retriedAt < DAY_MS ? report.attempts : 0;
  if (today >= DAILY_LIMITS.reportRetries) {
    return { error: `You’ve tried ${DAILY_LIMITS.reportRetries} times today. Please try again tomorrow.` };
  }
  const { count } = await db.feedbackReport.updateMany({
    where: { sessionId, status: "FAILED" },
    data: { status: "PENDING", error: null, attempts: today + 1, retriedAt: now },
  });
  if (count) {
    await inngest.send(interviewReportRequested.create({ sessionId }, { id: `report:${sessionId}:${+now}` }));
  }
  redirect(`/interviews/${sessionId}`);
}
