"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";
import { requireUserId } from "@/modules/onboarding/queries";
import { toFieldErrors, type FieldErrors } from "@/modules/onboarding/schemas";
import { ONBOARDING_COMPLETE } from "@/modules/onboarding/steps";

import { goalSchema } from "./schemas";

export type GoalActionResult = { ok: false; errors: FieldErrors; message?: string } | null;

/**
 * Save what the user is preparing for. Saving a goal uses no credit; planning
 * its roadmap does (Phase 4).
 *
 * - The active goal has no roadmap yet (a FAILED one was refunded and doesn't
 *   count): it's updated in place, so editing the form doesn't pile up goals.
 * - It has a roadmap (or there's none): a new goal becomes the active one and
 *   the old one stays in their history with its roadmap.
 * - Its roadmap is still being planned: refused. Switching then would leave
 *   the planning job to charge a credit for a roadmap nobody sees.
 */
export async function saveGoal(_previous: GoalActionResult, formData: FormData): Promise<GoalActionResult> {
  const userId = await requireUserId();
  const parsed = goalSchema.safeParse({
    targetRole: formData.get("targetRole") ?? "",
    hoursPerWeek: formData.get("hoursPerWeek") ?? undefined,
    targetDate: formData.get("targetDate") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { ok: false, errors: toFieldErrors(parsed.error) };

  const db = getDatabase();
  const { onboardingStep } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { onboardingStep: true } });
  if (onboardingStep < ONBOARDING_COMPLETE) redirect("/onboarding");

  const { targetRole, hoursPerWeek, targetDate, notes } = parsed.data;
  const fields = {
    targetRole,
    hoursPerWeek,
    // A calendar date, stored at UTC midnight (`@db.Date`).
    targetDate: targetDate ? new Date(`${targetDate}T00:00:00Z`) : null,
    notes,
  };

  const saved = await db.$transaction(async (tx) => {
    // Locks the user's row like startPlanning does, so a roadmap can't start planning between this check and the switch.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const active = await tx.goal.findFirst({
      where: { userId, isActive: true },
      select: { id: true, roadmaps: { where: { status: { not: "FAILED" } }, select: { status: true } } },
    });
    if (active?.roadmaps.some((roadmap) => roadmap.status === "PLANNING")) return false;
    if (active && active.roadmaps.length === 0) {
      // A JD goal being edited into a role goal drops its job description (it stays in their history).
      await tx.goal.update({ where: { id: active.id }, data: { ...fields, type: "ROLE", jobDescriptionId: null } });
    } else {
      // Only one active goal per user (partial unique index), so retire the old one first.
      if (active) await tx.goal.update({ where: { id: active.id }, data: { isActive: false } });
      await tx.goal.create({ data: { userId, type: "ROLE", ...fields } });
    }
    // The profile's role prefills forms elsewhere; keep it the same as the goal.
    await tx.profile.upsert({
      where: { userId },
      create: { userId, targetRoleText: targetRole },
      update: { targetRoleText: targetRole },
    });
    return true;
  });
  if (!saved) {
    return {
      ok: false,
      errors: {},
      message: "Your roadmap is still being planned. You can change your goal once it’s ready, usually in a minute or two.",
    };
  }

  revalidatePath("/dashboard");
  // Next comes the quick check, then planning.
  redirect("/roadmap/new/check");
}
