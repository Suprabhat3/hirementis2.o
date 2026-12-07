import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";
import { formatResetDate } from "@/modules/credits/format";
import type { CreditBalance } from "@/modules/credits/service";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { OPEN_INTERVIEW_STATUSES } from "./config";

const eligibleItems = (userId: string) => ({
  status: { in: ["IN_PROGRESS", "COMPLETED"] },
  roadmap: { userId, status: { in: ["ACTIVE", "COMPLETED"] }, goal: { isActive: true } },
}) satisfies Prisma.RoadmapItemWhereInput;

const topicSelect = { id: true, libraryModule: { select: { title: true } } } satisfies Prisma.RoadmapItemSelect;

export async function requireInterviewUser(path = "/interviews") {
  const session = await readSession(new Headers(await headers()));
  if (!session?.user.emailVerified) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (session.user.onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");
  return session.user;
}

export function interviewCredit(db: Prisma.TransactionClient, sessionId: string) {
  return db.creditUse.findUnique({
    where: { kind_refId: { kind: "INTERVIEW", refId: sessionId } },
    select: { id: true, status: true, refundReason: true },
  });
}

export function interviewCreditLine(balance: CreditBalance, timeZone: string) {
  const reset = formatResetDate(balance.window.end, timeZone);
  return balance.interviews.left === 0 ? `No interview credits left · resets ${reset}`
    : `Uses 1 interview credit · ${balance.interviews.left} left · resets ${reset}`;
}

export function listInterviewTopics(userId: string) {
  return getDatabase().roadmapItem.findMany({
    where: eligibleItems(userId), select: topicSelect, orderBy: [{ phase: "asc" }, { order: "asc" }],
  });
}

export function findInterviewTopic(db: Prisma.TransactionClient, userId: string, id: string) {
  return db.roadmapItem.findFirst({
    where: { ...eligibleItems(userId), id },
    select: { ...topicSelect, roadmap: { select: { goalId: true } } },
  });
}

export function suggestedInterview(userId: string) {
  return getDatabase().roadmapItem.findFirst({
    where: { ...eligibleItems(userId), status: "COMPLETED", interviews: { none: {} } },
    orderBy: [{ completedAt: "desc" }, { id: "asc" }],
    select: topicSelect,
  });
}

export function listInterviews(userId: string) {
  return getDatabase().interviewSession.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true, type: true, focus: true, durationMin: true, status: true, createdAt: true,
      report: { select: { status: true, overallScore: true } },
    },
  });
}

export function openInterview(userId: string) {
  return getDatabase().interviewSession.findFirst({
    where: { userId, status: { in: [...OPEN_INTERVIEW_STATUSES] } }, select: { id: true },
  });
}

export function interviewView(userId: string, id: string) {
  return getDatabase().interviewSession.findFirst({
    where: { id, userId },
    select: {
      id: true, type: true, focus: true, durationMin: true, status: true, connectedSec: true,
      failureReason: true, audioFileId: true, connectAttempts: true, callToken: true, createdAt: true, roadmapItemId: true,
      turns: { orderBy: { index: "asc" }, select: { index: true, speaker: true, text: true, startMs: true, questionId: true } },
    },
  });
}
