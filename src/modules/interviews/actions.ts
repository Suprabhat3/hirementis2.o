"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";

import { inngest } from "@/inngest/client";
import { interviewPlanRequested } from "@/inngest/events";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import { formatResetDate } from "@/modules/credits/format";
import { PLAN_LIMITS } from "@/modules/credits/plans";
import { OutOfCreditsError, refundFailedCredit, reserveCredit } from "@/modules/credits/service";

import { INTERVIEW_TYPES, MAX_CONNECT_ATTEMPTS, NO_JOB, OPEN_INTERVIEW_STATUSES, START_TOKEN_MINUTES, VAPI_UNAVAILABLE } from "./config";
import { findInterviewTopic, interviewCredit, requireInterviewUser } from "./queries";

const createInput = z.object({
  type: z.enum(INTERVIEW_TYPES),
  duration: z.enum(["10", "20"]).transform((value) => value === "10" ? 10 as const : 20 as const),
  itemId: z.string().max(100),
  topic: z.string().trim().max(80),
}).refine(({ type, itemId, topic }) => type !== "TECHNICAL" || Boolean(itemId || topic));

class InterviewInputError extends Error {}

const TOO_MANY_ATTEMPTS = `You’ve tried to connect ${MAX_CONNECT_ATTEMPTS} times. Cancel this interview to get your credit back, then start a new one.`;

export async function createInterview(_previous: { error: string } | null, form: FormData) {
  const user = await requireInterviewUser("/interviews/new");
  if (!getInterviewProvider()) return { error: VAPI_UNAVAILABLE };
  const parsed = createInput.safeParse({
    type: form.get("type"), duration: form.get("duration"),
    itemId: form.get("itemId") ?? "", topic: form.get("topic") ?? "",
  });
  if (!parsed.success) return { error: "Choose an interview type and length. For technical practice, choose a roadmap item or enter a topic of up to 80 characters." };

  const { type, duration, itemId, topic } = parsed.data;
  const db = getDatabase();
  const id = randomUUID();
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${user.id} FOR UPDATE`;
      const { plan } = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: { plan: true } });
      if (duration > PLAN_LIMITS[plan].interviewMaxMinutes) throw new InterviewInputError("That length isn’t available on your plan.");
      const existing = await tx.interviewSession.findFirst({
        where: { userId: user.id, status: { in: [...OPEN_INTERVIEW_STATUSES] } }, select: { id: true },
      });
      if (existing) throw new InterviewInputError("Finish or cancel your open interview first.");
      const item = type === "TECHNICAL" && itemId ? await findInterviewTopic(tx, user.id, itemId) : null;
      if (type === "TECHNICAL" && itemId && !item) throw new InterviewInputError("Choose an eligible item from your current roadmap.");
      const goal = item ? null : await tx.goal.findFirst({
        where: { userId: user.id, isActive: true },
        select: { id: true, targetRole: true, jobDescription: { select: { id: true, status: true } } },
      });
      // Job-specific practice is for the active goal's job description, once it has been read.
      const job = type === "COMPANY" && goal?.jobDescription?.status === "DONE" ? goal.jobDescription : null;
      if (type === "COMPANY" && !job) throw new InterviewInputError(NO_JOB);
      await reserveCredit(tx, { userId: user.id, kind: "INTERVIEW", refId: id });
      await tx.interviewSession.create({
        data: {
          id, userId: user.id, type, durationMin: duration, difficulty: 2,
          focus: type === "TECHNICAL" ? item?.libraryModule.title ?? topic : type === "COMPANY" ? goal?.targetRole : null,
          roadmapItemId: item?.id, goalId: item?.roadmap.goalId ?? goal?.id, jobDescriptionId: job?.id,
        },
      });
    });
  } catch (error) {
    if (error instanceof InterviewInputError) return { error: error.message };
    if (error instanceof OutOfCreditsError) return { error: `Your interview credits reset on ${formatResetDate(error.resetsAt, user.timezone)}.` };
    throw error;
  }

  try {
    await inngest.send(interviewPlanRequested.create({ sessionId: id, userId: user.id }, { id: `interview-plan-${id}` }));
  } catch {
    await db.$transaction(async (tx) => {
      const failed = await tx.interviewSession.updateMany({
        where: { id, status: "PLANNING" },
        data: { status: "FAILED", failureReason: "We couldn’t schedule interview preparation. Please try again." },
      });
      const credit = failed.count ? await interviewCredit(tx, id) : null;
      if (credit) await refundFailedCredit(credit.id, tx);
    });
  }
  redirect(`/interviews/${id}`);
}

export async function startInterview(sessionId: string, consent: boolean) {
  const user = await requireInterviewUser(`/interviews/${sessionId}`);
  if (consent !== true) return { error: "Please confirm that you agree to audio recording and transcription." };
  const provider = getInterviewProvider();
  if (!provider) return { error: VAPI_UNAVAILABLE };
  const db = getDatabase();
  const session = await db.interviewSession.findFirst({
    where: { id: sessionId, userId: user.id, status: "READY" },
    select: { type: true, durationMin: true, focus: true, connectAttempts: true, goal: { select: { targetRole: true } } },
  });
  const type = INTERVIEW_TYPES.find((option) => option === session?.type);
  if (!session || !type || (session.durationMin !== 10 && session.durationMin !== 20)) {
    return { error: "This interview is no longer ready to start." };
  }
  const credit = await interviewCredit(db, sessionId);
  if (credit?.status !== "RESERVED") return { error: "This interview’s credit is no longer reserved." };
  if (session.connectAttempts >= MAX_CONNECT_ATTEMPTS) return { error: TOO_MANY_ATTEMPTS };

  const callToken = randomBytes(32).toString("base64url");
  try {
    const config = await provider.startConfig({
      type, durationMin: session.durationMin, focus: session.focus, callToken,
      candidateName: user.name.trim().split(/\s+/)[0] || "there", targetRole: session.goal?.targetRole ?? "your next role",
    });
    const updated = await db.interviewSession.updateMany({
      where: { id: sessionId, userId: user.id, status: "READY", providerCallId: null, connectAttempts: { lt: MAX_CONNECT_ATTEMPTS } },
      data: {
        callToken, callTokenExpiresAt: new Date(Date.now() + START_TOKEN_MINUTES * 60_000),
        connectAttempts: { increment: 1 },
      },
    });
    return updated.count ? { config } : { error: "This interview is no longer ready to start." };
  } catch (error) {
    console.error("[interviews] Could not issue start configuration", error instanceof Error ? error.name : "unknown error");
    return { error: "We couldn’t connect to the interview service. Try again." };
  }
}

export async function cancelInterview(sessionId: string) {
  const user = await requireInterviewUser(`/interviews/${sessionId}`);
  const cancelled = await getDatabase().$transaction(async (tx) => {
    const updated = await tx.interviewSession.updateMany({
      where: { id: sessionId, userId: user.id, status: { in: ["PLANNING", "READY"] } },
      data: { status: "ABANDONED", failureReason: "You cancelled this interview.", callToken: null, callTokenExpiresAt: null },
    });
    if (!updated.count) return false;
    const credit = await interviewCredit(tx, sessionId);
    if (credit?.status === "RESERVED") await refundFailedCredit(credit.id, tx);
    return true;
  });
  if (!cancelled) return { error: "This interview is no longer available to cancel. Refresh to see its status." };
  redirect(`/interviews/${sessionId}`);
}
