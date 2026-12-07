import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { CreditKind, CreditStatus, Plan } from "@/generated/prisma/enums";
import { getDatabase } from "@/lib/db";
import { LOBBY_EXPIRED } from "@/modules/interviews/config";

import { EARLY_END_REFUNDS_PER_WINDOW, PLAN_LIMITS, STALE_RESERVATION_MINUTES, limitFor } from "./plans";
import { creditWindow, type CreditWindow } from "./window";

/*
 * Credits (IMPLEMENTATION_PLAN.md § 5.4). Every roadmap or interview that uses
 * a credit has one CreditUse row, which moves:
 *
 *   RESERVED → CHARGED     the roadmap became active / the call passed 2 minutes
 *   RESERVED → REFUNDED    generation failed, the user ended the call early, or stale
 *   CHARGED  → REFUNDED    only for failures on our side or the provider's
 *
 * Rows count against the window they were reserved in (`periodStart`), so a
 * reservation made on the last day of a window doesn't eat into the next one.
 * Refunded rows don't count.
 */

type Tx = Prisma.TransactionClient;

export type CreditCount = { limit: number; used: number; left: number };

export type CreditBalance = {
  plan: Plan;
  roadmaps: CreditCount;
  interviews: CreditCount;
  window: CreditWindow;
};

/** Thrown by reserveCredit when the window's credits are used up. */
export class OutOfCreditsError extends Error {
  constructor(
    readonly kind: CreditKind,
    readonly resetsAt: Date,
  ) {
    super(`No ${kind.toLowerCase()} credits left until ${resetsAt.toISOString()}.`);
    this.name = "OutOfCreditsError";
  }
}

async function windowFor(db: Tx, userId: string, now: Date) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { plan: true, createdAt: true } });
  return { plan: user.plan, window: creditWindow(user.createdAt, now, PLAN_LIMITS[user.plan].periodDays) };
}

function countUsed(db: Tx, userId: string, kind: CreditKind, window: CreditWindow) {
  return db.creditUse.count({
    where: { userId, kind, periodStart: window.start, status: { not: "REFUNDED" } },
  });
}

const count = (limit: number, used: number): CreditCount => ({ limit, used, left: Math.max(0, limit - used) });

/** What's left this window and when it resets. Reserved credits count as used. */
export async function getCreditBalance(userId: string, now = new Date()): Promise<CreditBalance> {
  const db = getDatabase();
  const { plan, window } = await windowFor(db, userId, now);
  const [roadmaps, interviews] = await Promise.all([
    countUsed(db, userId, "ROADMAP", window),
    countUsed(db, userId, "INTERVIEW", window),
  ]);
  return {
    plan,
    roadmaps: count(limitFor(plan, "ROADMAP"), roadmaps),
    interviews: count(limitFor(plan, "INTERVIEW"), interviews),
    window,
  };
}

/**
 * Reserve one credit for `refId` (a roadmap or interview session id) inside
 * the caller's transaction, so the credit and the thing it pays for are
 * created together or not at all.
 *
 * The user's row is locked first, so two requests at once (two tabs, a double
 * click) take turns: the second one sees the first one's reservation and gets
 * OutOfCreditsError instead of using the same credit twice.
 */
export async function reserveCredit(
  tx: Tx,
  { userId, kind, refId }: { userId: string; kind: CreditKind; refId: string },
  now = new Date(),
) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  const { plan, window } = await windowFor(tx, userId, now);
  const used = await countUsed(tx, userId, kind, window);
  if (used >= limitFor(plan, kind)) throw new OutOfCreditsError(kind, window.end);
  return tx.creditUse.create({
    data: { userId, kind, refId, periodStart: window.start },
    select: { id: true, periodStart: true },
  });
}

/**
 * Charge a reserved credit. Returns false if it was already settled (charged
 * or refunded), so retried jobs and repeated webhooks are harmless.
 */
export async function chargeCredit(creditUseId: string, db: Tx = getDatabase()) {
  const { count } = await db.creditUse.updateMany({
    where: { id: creditUseId, status: "RESERVED" },
    data: { status: "CHARGED", settledAt: new Date() },
  });
  return count === 1;
}

/**
 * Give a credit back because something failed on our side or the provider's:
 * planning failed, or the call dropped. Works on charged credits too, since a
 * call can drop after the 2-minute mark. Returns false if already refunded.
 */
export async function refundFailedCredit(creditUseId: string, db: Tx = getDatabase()) {
  const { count } = await db.creditUse.updateMany({
    where: { id: creditUseId, status: { in: ["RESERVED", "CHARGED"] } },
    data: { status: "REFUNDED", refundReason: "FAILED", settledAt: new Date() },
  });
  return count === 1;
}

/**
 * The user ended an interview before it was charged. The first time in a
 * window, the credit comes back; after that, the call counts.
 */
export async function settleEndedEarly(creditUseId: string, db?: Tx): Promise<CreditStatus | null> {
  async function settle(tx: Tx): Promise<CreditStatus | null> {
    const use = await tx.creditUse.findUnique({
      where: { id: creditUseId },
      select: { userId: true, kind: true, status: true, periodStart: true },
    });
    if (!use) return null;
    if (use.kind !== "INTERVIEW" || use.status !== "RESERVED") return use.status;

    // Same lock as reserveCredit, so two calls ending at once can't both get the refund.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${use.userId} FOR UPDATE`;
    const refunded = await tx.creditUse.count({
      where: { userId: use.userId, kind: "INTERVIEW", periodStart: use.periodStart, refundReason: "ENDED_EARLY" },
    });
    const status: CreditStatus = refunded < EARLY_END_REFUNDS_PER_WINDOW ? "REFUNDED" : "CHARGED";
    await tx.creditUse.updateMany({
      where: { id: creditUseId, status: "RESERVED" },
      data: { status, refundReason: status === "REFUNDED" ? "ENDED_EARLY" : null, settledAt: new Date() },
    });
    return status;
  }
  return db ? settle(db) : getDatabase().$transaction(settle);
}

/** Shown on a roadmap whose planning never finished; the page adds that the credit came back. */
const STALE_ROADMAP_REASON = "Planning took too long and was stopped. Please try again.";

/**
 * Refund reservations nobody settled, e.g. a job that died before charging or
 * refunding. Run hourly by the `credits/release-stale` job. Returns how many.
 *
 * A refunded roadmap credit also fails its roadmap if it's still PLANNING, in
 * the same transaction. Otherwise the roadmap would block every new attempt
 * for that goal, and a late planning run could still make it ACTIVE without
 * a charged credit (saveRoadmap refuses that, but only this keeps the row
 * from staying PLANNING forever).
 */
export async function releaseStaleReservations(now = new Date()) {
  const cutoff = new Date(now.getTime() - STALE_RESERVATION_MINUTES * 60 * 1000);
  return getDatabase().$transaction(async (tx) => {
    const stale = await tx.creditUse.findMany({
      where: { status: "RESERVED", createdAt: { lt: cutoff } },
      select: { id: true, kind: true, refId: true },
    });
    if (stale.length === 0) return 0;

    const abandoned = await tx.interviewSession.updateManyAndReturn({
      where: { id: { in: stale.filter((use) => use.kind === "INTERVIEW").map((use) => use.refId) }, status: { in: ["PLANNING", "READY"] } },
      data: { status: "ABANDONED", failureReason: LOBBY_EXPIRED, callToken: null, callTokenExpiresAt: null },
      select: { id: true },
    });
    const abandonedIds = new Set(abandoned.map(({ id }) => id));
    const releasable = stale.filter((use) => use.kind !== "INTERVIEW" || abandonedIds.has(use.refId));
    const { count } = await tx.creditUse.updateMany({
      where: { id: { in: releasable.map((use) => use.id) }, status: "RESERVED" },
      data: { status: "REFUNDED", refundReason: "STALE", settledAt: now },
    });
    const roadmapIds = stale.filter((use) => use.kind === "ROADMAP").map((use) => use.refId);
    if (roadmapIds.length) {
      await tx.roadmap.updateMany({
        where: { id: { in: roadmapIds }, status: "PLANNING" },
        data: { status: "FAILED", failureReason: STALE_ROADMAP_REASON },
      });
    }
    return count;
  });
}
