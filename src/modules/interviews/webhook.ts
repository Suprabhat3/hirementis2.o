import "server-only";

import { after } from "next/server";

import { Prisma } from "@/generated/prisma/client";
import { inngest } from "@/inngest/client";
import { interviewCallEnded, interviewStarted } from "@/inngest/events";
import { answerNoteSchema, interviewPlanSchema } from "@/lib/ai/schemas/interview";
import { getDatabase } from "@/lib/db";
import { getInterviewProvider } from "@/lib/interview-provider";
import type { CallIdentity, EndedCall, ProviderEvent, ToolCall, ToolResult } from "@/lib/interview-provider/types";

import { MAX_CONNECT_ATTEMPTS } from "./config";
import { interviewCredit } from "./queries";

type Tx = Prisma.TransactionClient;
const INVALID = "This interview isn’t valid. End the call now.";

type Handled = {
  results?: ToolResult[];
  started?: { sessionId: string; callId: string; durationMin: number };
  finishId?: string;
  reject?: boolean;
};

/**
 * Finds and locks the call's session: by its bound call id, or by its one-time
 * call token while the session is READY and unbound. A new call must present
 * an unexpired token; an end report may bind with an expired one, because the
 * token is single-use and the call has already happened.
 */
async function lockCall(tx: Tx, identity: CallIdentity, allowExpiredToken: boolean) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "InterviewSession"
    WHERE "providerCallId" = ${identity.callId}
       OR ("callToken" = ${identity.callToken}
           AND (${allowExpiredToken}::boolean OR "callTokenExpiresAt" > CURRENT_TIMESTAMP)
           AND "status" = 'READY' AND "providerCallId" IS NULL)
    ORDER BY "providerCallId" NULLS LAST
    LIMIT 1
    FOR UPDATE
  `;
  if (!row) return null;
  const session = await tx.interviewSession.findUniqueOrThrow({ where: { id: row.id } });
  if (session.providerCallId === identity.callId) return session;
  const credit = await interviewCredit(tx, session.id);
  return credit?.status === "RESERVED" ? session : null;
}

function persistEnd(tx: Tx, sessionId: string, report: EndedCall) {
  return tx.interviewSession.updateMany({
    where: { id: sessionId, status: { in: ["READY", "IN_PROGRESS"] } },
    data: {
      providerCallId: report.providerCallId, callToken: null, callTokenExpiresAt: null,
      endedAt: report.endedAt ?? new Date(), status: "PROCESSING",
      rawEndReport: report.raw as Prisma.InputJsonValue,
    },
  });
}

function candidateSpoke(report: EndedCall) {
  return report.turns.some((turn) => turn.speaker === "CANDIDATE");
}

/** A call the candidate never spoke in goes back to the lobby, so they can try again on the same credit. */
async function resetToLobby(tx: Tx, sessionId: string) {
  await tx.interviewToolResult.deleteMany({ where: { sessionId } });
  await tx.interviewArtifact.deleteMany({ where: { sessionId } });
  await tx.interviewSession.updateMany({
    where: { id: sessionId, status: { in: ["READY", "IN_PROGRESS"] } },
    data: {
      status: "READY", providerCallId: null, startedAt: null, endedAt: null, questionIndex: 0,
      callToken: null, callTokenExpiresAt: null, rawEndReport: Prisma.DbNull,
    },
  });
}

type LockedSession = { id: string; status: string; connectAttempts: number };

/**
 * Applies an end report to a locked session. Returns true when the finish job
 * should run. A silent call with attempts left resets to the lobby; otherwise
 * the session moves to PROCESSING and the finish job settles the credit.
 */
async function applyEndReport(tx: Tx, session: LockedSession, report: EndedCall) {
  if (session.status === "PROCESSING") return true;
  if (session.status !== "READY" && session.status !== "IN_PROGRESS") return false;
  if (!candidateSpoke(report) && session.connectAttempts < MAX_CONNECT_ATTEMPTS) {
    const credit = await interviewCredit(tx, session.id);
    if (credit?.status === "RESERVED") {
      await resetToLobby(tx, session.id);
      return false;
    }
  }
  const saved = await persistEnd(tx, session.id, report);
  return saved.count > 0;
}

export function sendInterviewFinish(sessionId: string) {
  return inngest.send(interviewCallEnded.create({ sessionId }, { id: `interview-finish-${sessionId}` }));
}

/** Saves an end report fetched from the provider. Returns true when the finish job should run. */
export async function saveReconciledEnd(sessionId: string, report: EndedCall) {
  const db = getDatabase();
  return db.$transaction(async (tx) => {
    const [locked] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "InterviewSession" WHERE id = ${sessionId} AND "providerCallId" = ${report.providerCallId} FOR UPDATE
    `;
    if (!locked) return false;
    const session = await tx.interviewSession.findUniqueOrThrow({
      where: { id: sessionId }, select: { id: true, status: true, connectAttempts: true },
    });
    return applyEndReport(tx, session, report);
  });
}

export async function handleInterviewEvent(event: ProviderEvent): Promise<ToolResult[] | undefined> {
  if (event.kind === "ignored") return;
  const handled = await getDatabase().$transaction(async (tx): Promise<Handled> => {
    const session = await lockCall(tx, event, event.kind === "ended");
    if (event.kind === "ended") {
      if (!session) return {};
      return await applyEndReport(tx, session, event.report) ? { finishId: session.id } : {};
    }
    if (!session || (session.status !== "READY" && session.status !== "IN_PROGRESS")) {
      return {
        results: event.kind === "tools" ? event.tools.map(({ id }) => ({ toolCallId: id, error: INVALID })) : undefined,
        reject: true,
      };
    }
    const shouldBind = !session.providerCallId;
    const startedAt = session.startedAt ?? (event.kind === "started" ? event.startedAt : null) ?? new Date();
    if (shouldBind) {
      await tx.interviewSession.update({
        where: { id: session.id },
        data: { providerCallId: event.callId, startedAt, status: "IN_PROGRESS", callToken: null, callTokenExpiresAt: null },
      });
    }
    const results: ToolResult[] = [];
    if (event.kind === "tools") {
      const parsed = interviewPlanSchema.safeParse(session.plan);
      let index = session.questionIndex;
      for (const tool of event.tools) {
        const where = { sessionId_toolCallId: { sessionId: session.id, toolCallId: tool.id } };
        const prior = await tx.interviewToolResult.findUnique({ where });
        if (prior) {
          results.push(prior.result as ToolResult);
          continue;
        }
        const result = await resolveTool(tool, index);
        await tx.interviewToolResult.create({ data: { sessionId: session.id, toolCallId: tool.id, result } });
        results.push(result);
      }
      if (index !== session.questionIndex) {
        await tx.interviewSession.update({ where: { id: session.id }, data: { questionIndex: index } });
      }

      async function resolveTool(tool: ToolCall, next: number): Promise<ToolResult> {
        const toolCallId = tool.id;
        if (!parsed.success || !session) return { toolCallId, error: INVALID };
        const plan = parsed.data;
        const elapsed = Math.max(0, Date.now() - +startedAt);
        if (tool.name === "get_next_question") {
          const minutesLeft = Math.max(0, session.durationMin - Math.floor(elapsed / 60_000));
          const question = plan.questions[next];
          if (!question || !minutesLeft) {
            return { toolCallId, result: JSON.stringify({
              done: true, closing: plan.closing, instruction: "Thank them, give the closing, then end the call.",
            }) };
          }
          index++;
          return { toolCallId, result: JSON.stringify({
            id: question.id, number: next + 1, total: plan.questions.length, prompt: question.prompt,
            followUps: question.followUps, rubric: question.rubric, minutes: question.minutes, minutesLeft,
            ...(next === 0 ? { opening: plan.opening } : {}),
          }) };
        }
        if (tool.name === "record_answer_note") {
          let args = tool.arguments;
          if (typeof args === "string") {
            try { args = JSON.parse(args); } catch { return { toolCallId, error: "Invalid answer note." }; }
          }
          const note = answerNoteSchema.safeParse(args);
          if (!note.success || !plan.questions.slice(0, index).some(({ id }) => id === note.data.questionId)) {
            return { toolCallId, error: "Invalid answer note or question id." };
          }
          await tx.interviewArtifact.create({
            data: { sessionId: session.id, kind: "NOTE", atMs: elapsed, content: note.data },
          });
          return { toolCallId, result: "Saved." };
        }
        return { toolCallId, error: "Unknown interview tool." };
      }
    }
    return {
      results: event.kind === "tools" ? results : undefined,
      started: shouldBind || event.kind === "started"
        ? { sessionId: session.id, callId: event.callId, durationMin: session.durationMin } : undefined,
    };
  });

  const { started, finishId, reject } = handled;
  if (reject && event.kind !== "ended") {
    // A call we didn't authorise (forged, reused or expired token): hang up rather than trust the model to.
    after(async () => {
      try {
        await getInterviewProvider()?.endCall(event);
      } catch (error) {
        console.error("[interviews] Could not end an unauthorised call", error instanceof Error ? error.name : "unknown error");
      }
    });
  }
  if (started || finishId) {
    after(async () => {
      try {
        if (started) {
          await inngest.send(interviewStarted.create(started, { id: `interview-started-${started.sessionId}-${started.callId}` }));
        }
        if (finishId) await sendInterviewFinish(finishId);
      } catch (error) {
        // Scheduled recovery picks up the durable status if the enqueue fails.
        console.error("[interviews] Could not enqueue call follow-up", error instanceof Error ? error.name : "unknown error");
      }
    });
  }
  return handled.results;
}
