import "server-only";

import { inngest } from "@/inngest/client";
import { interviewCallEnded, interviewReportRequested, interviewStarted } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import type { EndedCall } from "@/lib/interview-provider/types";
import { isStorageConfigured, uploadPrivateFile } from "@/lib/storage";
import { INTERVIEW_CHARGE_AFTER_SECONDS } from "@/modules/credits/plans";
import { chargeCredit, refundFailedCredit, settleEndedEarly } from "@/modules/credits/service";
import { recordProgress } from "@/modules/gamification/award";

import {
  CALL_FAILED, CALL_LOST, IN_PROGRESS_DEADLINE_MINUTES, INTERVIEW_XP, NO_ANSWER, PROCESSING_DEADLINE_HOURS,
  RECONCILE_BUFFER_MINUTES,
} from "./config";
import { interviewCredit } from "./queries";
import { saveReconciledEnd, sendInterviewFinish } from "./webhook";

function isFailedCall(reason: string, connected: boolean) {
  return !connected || /pipeline-error|vapifault|^worker-|^assistant-request-|^call\.(start|in-progress)\.error|microphone|permission-denied|^error-|^customer-(did-not-answer|busy|failed-to-connect)$/i.test(reason);
}

async function copyRecording(sessionId: string) {
  const db = getDatabase();
  const provider = getInterviewProvider();
  if (!provider || !isStorageConfigured()) return;
  const session = await db.interviewSession.findUnique({ where: { id: sessionId } });
  if (session?.status !== "PROCESSING" || !session.rawEndReport || session.audioFileId) return;

  const call = provider.normalizeEndReport(session.rawEndReport);
  if (isFailedCall(call.endedReason, Boolean(call.startedAt ?? session.startedAt))) return;
  const audio = await provider.downloadRecording(call);
  if (!audio) return;

  const { fileId } = await uploadPrivateFile({
    bytes: new Uint8Array(audio.bytes), fileName: `${sessionId}.${/wav/i.test(audio.mime) ? "wav" : "mp3"}`,
    folder: "recordings", userId: session.userId, useUniqueFileName: false,
  });
  await db.interviewSession.updateMany({ where: { id: sessionId, status: "PROCESSING" }, data: { audioFileId: fileId } });
}

async function settleSession(sessionId: string) {
  const provider = getInterviewProvider();
  if (!provider) throw new Error("Interview provider unavailable during call settlement.");
  return getDatabase().$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "InterviewSession" WHERE id = ${sessionId} AND status = 'PROCESSING' FOR UPDATE
    `;
    if (!locked) return { skipped: true };

    const session = await tx.interviewSession.findUniqueOrThrow({ where: { id: sessionId } });
    const report = provider.normalizeEndReport(session.rawEndReport);
    const startedAt = report.startedAt ?? session.startedAt;
    const endedAt = report.endedAt ?? session.endedAt ?? new Date();
    const connectedSec = startedAt ? Math.max(0, Math.floor((+endedAt - +startedAt) / 1000)) : 0;
    const callFailed = isFailedCall(report.endedReason, Boolean(startedAt && endedAt >= startedAt));
    // A call the candidate never spoke in (for example, the browser gave up while Vapi
    // had already connected) isn't a practice session, so it's never charged.
    const noAnswer = !callFailed && !report.turns.some((turn) => turn.speaker === "CANDIDATE");
    const failed = callFailed || noAnswer;
    const credit = await interviewCredit(tx, sessionId);
    if (!credit) throw new Error("Interview is missing its credit reservation.");

    if (failed) {
      await refundFailedCredit(credit.id, tx);
    } else if (connectedSec >= INTERVIEW_CHARGE_AFTER_SECONDS) {
      const charged = await chargeCredit(credit.id, tx);
      if (charged || credit.status === "CHARGED") {
        await recordProgress(tx, session.userId, [{ reason: "INTERVIEW_COMPLETED", refId: sessionId, amount: INTERVIEW_XP }],
          { activity: true, now: endedAt });
        // Charged calls get a feedback report (docs/PHASE_8_PLAN.md § 4.1).
        await tx.feedbackReport.upsert({ where: { sessionId }, create: { sessionId }, update: {} });
      }
    } else {
      await settleEndedEarly(credit.id, tx);
    }

    if (report.turns.length) {
      await tx.interviewTurn.createMany({
        data: report.turns.map((turn, index) => ({ ...turn, sessionId, index })),
        skipDuplicates: true,
      });
    }
    await tx.interviewSession.update({
      where: { id: sessionId },
      data: {
        startedAt, endedAt, connectedSec, durationSec: connectedSec, costCents: report.costCents, endedReason: report.endedReason,
        status: failed ? "FAILED" : "COMPLETED", failureReason: callFailed ? CALL_FAILED : noAnswer ? NO_ANSWER : null,
      },
    });
    return { failed };
  });
}

export const finishInterviewJob = inngest.createFunction({
  id: "interview-finish",
  triggers: [interviewCallEnded],
  retries: 3,
  singleton: { mode: "skip", key: "event.data.sessionId" },
}, async ({ event, step }) => {
  const { sessionId } = event.data;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const copied = await step.run(`copy-recording-${attempt}`, async () => {
      try {
        await copyRecording(sessionId);
        return true;
      } catch (error) {
        console.error("[interviews] Could not archive recording", {
          sessionId, attempt, error: error instanceof Error ? error.name : "unknown error",
        });
        return false;
      }
    });
    if (copied) break;
    if (attempt < 3) await step.sleep(`recording-retry-${attempt}`, attempt === 1 ? "15s" : "1m");
  }
  const settled = await step.run("save-transcript-and-settle-credit", () => settleSession(sessionId));
  // Separate step, so a failed send is retried without settling again. The event id dedupes repeats.
  await step.run("queue-report", async () => {
    const report = await getDatabase().feedbackReport.findUnique({ where: { sessionId }, select: { status: true } });
    if (report?.status !== "PENDING") return false;
    await inngest.send(interviewReportRequested.create({ sessionId }, { id: `report:${sessionId}` }));
    return true;
  });
  return settled;
});

/**
 * Asks the provider whether the session's call has ended and saves the report.
 * Returns true when the finish job should run. With `callId`, only that call
 * counts: a later attempt on the same session has its own reconcile job.
 */
async function refreshEndedCall(sessionId: string, callId?: string) {
  const session = await getDatabase().interviewSession.findUnique({
    where: { id: sessionId }, select: { status: true, providerCallId: true },
  });
  if (callId && session?.providerCallId !== callId) return false;
  if (session?.status === "PROCESSING") return true;
  if (session?.status !== "IN_PROGRESS" || !session.providerCallId) return false;
  const provider = getInterviewProvider();
  if (!provider) return false;
  const report: EndedCall | null = await provider.fetchEndedCall(session.providerCallId);
  if (!report) return false;
  return saveReconciledEnd(sessionId, report);
}

/** Fails a session stuck past its deadline and gives the credit back, which also frees the user to start another. */
async function failStuckSession(sessionId: string, status: "IN_PROGRESS" | "PROCESSING") {
  return getDatabase().$transaction(async (tx) => {
    const updated = await tx.interviewSession.updateMany({
      where: { id: sessionId, status },
      data: { status: "FAILED", failureReason: CALL_LOST, callToken: null, callTokenExpiresAt: null, endedAt: new Date() },
    });
    if (!updated.count) return false;
    const credit = await interviewCredit(tx, sessionId);
    if (credit) await refundFailedCredit(credit.id, tx);
    return true;
  });
}

export const reconcileInterviewJob = inngest.createFunction({
  id: "interview-reconcile", triggers: [interviewStarted], retries: 3,
  singleton: { mode: "skip", key: "event.data.callId" },
}, async ({ event, step }) => {
  const { sessionId, callId, durationMin } = event.data;
  await step.sleep("wait-for-report", `${durationMin + RECONCILE_BUFFER_MINUTES}m`);
  let ended = await step.run("fetch-ended-call", () => refreshEndedCall(sessionId, callId));
  if (!ended) {
    await step.sleep("give-vapi-more-time", `${RECONCILE_BUFFER_MINUTES}m`);
    ended = await step.run("fetch-ended-call-again", () => refreshEndedCall(sessionId, callId));
  }
  if (ended) await step.run("queue-finish", () => sendInterviewFinish(sessionId));
  return { ended };
});

export const recoverInterviewJobs = inngest.createFunction({
  id: "interview-recover", triggers: [{ cron: "*/15 * * * *" }],
}, async ({ step }) => {
  if (!getInterviewProvider()) return;
  // Past these deadlines a session is failed and refunded instead of retried forever.
  const expired = await step.run("fail-stuck-interviews", async () => {
    const now = Date.now();
    const stuck = await getDatabase().interviewSession.findMany({
      where: { OR: [
        { status: "PROCESSING", endedAt: { lt: new Date(now - PROCESSING_DEADLINE_HOURS * 3_600_000) } },
        // Longest call (20 min) plus the deadline; shorter calls are checked exactly below.
        { status: "IN_PROGRESS", startedAt: { lt: new Date(now - IN_PROGRESS_DEADLINE_MINUTES * 60_000) } },
      ] },
      select: { id: true, status: true, startedAt: true, durationMin: true },
      orderBy: { createdAt: "asc" },
      take: 50,
    });
    let failed = 0;
    for (const session of stuck) {
      if (session.status === "IN_PROGRESS") {
        const deadline = +session.startedAt! + (session.durationMin + IN_PROGRESS_DEADLINE_MINUTES) * 60_000;
        if (deadline > now) continue;
        // One last look: if the provider has the report, the recovery below finishes it normally.
        const ended = await refreshEndedCall(session.id).catch(() => false);
        if (ended) continue;
      }
      if (await failStuckSession(session.id, session.status as "IN_PROGRESS" | "PROCESSING")) failed += 1;
    }
    return failed;
  });

  const overdue = await step.run("find-overdue-interviews", () => getDatabase().interviewSession.findMany({
    where: { OR: [
      { status: "PROCESSING", endedAt: { lt: new Date(Date.now() - 15 * 60_000) } },
      { status: "IN_PROGRESS", startedAt: { lt: new Date(Date.now() - 45 * 60_000) } },
    ] },
    select: { id: true, status: true },
    orderBy: { createdAt: "asc" },
    take: 25,
  }));
  // A new event id per scheduled run also recovers a finish job that exhausted its retries.
  // One failing lookup doesn't stop the others.
  await Promise.all(overdue.map(({ id, status }) => step.run(`recover-${id}`, async () => {
    try {
      if (status === "PROCESSING" || await refreshEndedCall(id)) {
        await inngest.send(interviewCallEnded.create({ sessionId: id }));
      }
    } catch (error) {
      console.error("[interviews] Recovery lookup failed", { sessionId: id, error: error instanceof Error ? error.name : "unknown error" });
    }
  })));
  // A report whose event was lost, or whose run was cancelled, is queued again. A run already
  // in flight finishes first (one per session); the queued one then finds nothing to do.
  const reports = await step.run("requeue-stuck-reports", async () => {
    const stuck = await getDatabase().feedbackReport.findMany({
      where: { status: { in: ["PENDING", "PROCESSING"] }, updatedAt: { lt: new Date(Date.now() - 30 * 60_000) } },
      select: { sessionId: true }, orderBy: { createdAt: "asc" }, take: 25,
    });
    if (stuck.length) {
      const run = Date.now();
      await inngest.send(stuck.map(({ sessionId }) => interviewReportRequested.create({ sessionId }, { id: `report:${sessionId}:recover:${run}` })));
    }
    return stuck.length;
  });
  return { expired, recovered: overdue.length, reports };
});
