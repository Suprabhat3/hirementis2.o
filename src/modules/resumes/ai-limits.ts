import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { AiUnavailableError, type AiFeature } from "@/lib/ai";
import { getDatabase } from "@/lib/db";
import { DAILY_LIMITS } from "@/modules/credits/plans";

import { RESUME_MESSAGES } from "./config";
import { resumeAiUsage, type ResumeAiKind } from "./queries";
import type { AiActionError, UsageCount } from "./types";

/*
 * Daily limits for the resume builder's AI (docs/RESUME_BUILDER_PLAN.md § 6).
 *
 * How a use is counted, so two tabs can't both take the last one and a
 * failed answer costs nothing:
 * 1. Under a per-user advisory lock, count the last 24 hours of AiUsage rows
 *    for the limit's features. If there's room, write a *reservation* row
 *    (the real feature, model "reserved", zero tokens). It counts like a use,
 *    so a second tab waiting on the lock sees the limit reached.
 * 2. Run the AI with no transaction open. runStructured meters each call
 *    through a capturing `usageDb`, so we know the ids of the rows it wrote.
 * 3. Delete the reservation. If the answer was unusable (rejected by our
 *    checks, cut off, or a transport error), rename that call's rows to
 *    "<feature>.rejected": the cost is still recorded, but it isn't counted.
 * A crash between 1 and 3 leaves a reservation that counts for 24 hours;
 * that's rare and errs on the side of the limit.
 */

const RESERVED_MODEL = "reserved";

const LIMIT_MESSAGES: Record<ResumeAiKind, string> = {
  resumeWrites: RESUME_MESSAGES.writesUsed,
  resumeTailors: RESUME_MESSAGES.tailorsUsed,
  atsChecks: RESUME_MESSAGES.atsUsed,
};

/** Thrown inside a metered run to say the answer was unusable: the use isn't counted and the user sees `message`. */
export class RejectedAnswerError extends Error {
  constructor(public readonly userMessage: string = RESUME_MESSAGES.aiRejected) {
    super("The AI's answer was rejected.");
    this.name = "RejectedAnswerError";
  }
}

export type Meter = {
  /** Pass to runStructured as `usageDb`. */
  usageDb: Pick<Prisma.TransactionClient, "aiUsage">;
  /** Mark every call metered so far as rejected (e.g. before a retry). */
  rejectSoFar: () => void;
};

/** What a reserved run ended with: the work's value, the limit reached, or a message to show. */
export type ReservedRun<T> = { ok: true; value: T } | { ok: false; limited: true } | { ok: false; limited: false; error: string };

/**
 * The counting steps above for any limit: `hasRoom` runs under the advisory
 * lock `lockKey` and decides whether to reserve a use of `feature` for
 * `userId` (null for anonymous uses). The editor's per-user limits and the
 * public ATS checker's shared cap both go through here.
 */
export async function runReserved<T>(
  options: {
    lockKey: string;
    userId: string | null;
    feature: AiFeature;
    hasRoom: (tx: Prisma.TransactionClient) => Promise<boolean>;
  },
  work: (meter: Meter) => Promise<T>,
): Promise<ReservedRun<T>> {
  const db = getDatabase();
  const { userId, feature } = options;

  let reservationId: string | null;
  try {
    reservationId = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${options.lockKey}, 0))`;
      if (!(await options.hasRoom(tx))) return null;
      const reservation = await tx.aiUsage.create({
        data: { userId, feature, model: RESERVED_MODEL, inputTokens: 0, outputTokens: 0, costMicros: 0, latencyMs: 0 },
        select: { id: true },
      });
      return reservation.id;
    });
  } catch (error) {
    console.error("[resumes] Could not check the AI limit.", error instanceof Error ? error.name : typeof error);
    return { ok: false, limited: false, error: RESUME_MESSAGES.aiUnavailable };
  }
  if (!reservationId) return { ok: false, limited: true };

  const metered: string[] = [];
  const rejected: string[] = [];
  const meter: Meter = {
    usageDb: {
      aiUsage: {
        create: async (args: Prisma.AiUsageCreateArgs) => {
          const row = await db.aiUsage.create({ data: args.data, select: { id: true } });
          metered.push(row.id);
          return row;
        },
      },
    } as unknown as Pick<Prisma.TransactionClient, "aiUsage">,
    rejectSoFar: () => {
      rejected.push(...metered.splice(0));
    },
  };

  let result: ReservedRun<T>;
  try {
    result = { ok: true, value: await work(meter) };
  } catch (error) {
    meter.rejectSoFar();
    if (error instanceof RejectedAnswerError) result = { ok: false, limited: false, error: error.userMessage };
    else if (error instanceof AiUnavailableError) result = { ok: false, limited: false, error: RESUME_MESSAGES.aiUnavailable };
    else {
      console.error(`[resumes] ${feature} failed.`, error instanceof Error ? error.name : typeof error);
      result = { ok: false, limited: false, error: RESUME_MESSAGES.aiUnavailable };
    }
  }

  try {
    await db.$transaction([
      db.aiUsage.deleteMany({ where: { id: reservationId, model: RESERVED_MODEL } }),
      ...(rejected.length
        ? [db.aiUsage.updateMany({ where: { id: { in: rejected } }, data: { feature: `${feature}.rejected` } })]
        : []),
    ]);
  } catch (error) {
    console.error("[resumes] Could not settle an AI use.", error instanceof Error ? error.name : typeof error);
  }
  return result;
}

/**
 * Run `work` within the user's daily limit for `kind`. Returns the work's
 * value and the updated count, or an AiActionError with the message to show.
 */
export async function runMetered<T>(
  userId: string,
  kind: ResumeAiKind,
  feature: AiFeature,
  work: (meter: Meter) => Promise<T>,
): Promise<{ ok: true; value: T; usage: UsageCount } | AiActionError> {
  const result = await runReserved(
    {
      lockKey: `resume.ai:${kind}:${userId}`,
      userId,
      feature,
      hasRoom: async (tx) => (await resumeAiUsage(userId, tx))[kind].used < DAILY_LIMITS[kind],
    },
    work,
  );
  if (!result.ok) return { ok: false, error: result.limited ? LIMIT_MESSAGES[kind] : result.error };
  return { ok: true, value: result.value, usage: await usageFor(userId, kind) };
}

/** The user's count for one limit, after a use. */
export async function usageFor(userId: string, kind: ResumeAiKind): Promise<UsageCount> {
  const usage = await resumeAiUsage(userId);
  return usage[kind];
}

/** Whether a limit has room, without reserving it (for early checks before slower work). */
export async function hasRoom(userId: string, kind: ResumeAiKind) {
  const usage = await resumeAiUsage(userId);
  return usage[kind].used < usage[kind].limit;
}
