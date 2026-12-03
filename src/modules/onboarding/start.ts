"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";

import { findPopularRole } from "./roles";
import { ONBOARDING_COMPLETE } from "./steps";

/**
 * The landing hero's "Build my path" form.
 * - Signed out: start sign-up with the role carried along (as before).
 * - Signed in: save the role as their target role, then continue onboarding,
 *   or open the dashboard if onboarding is already done.
 */
export async function startWithRole(formData: FormData) {
  const typed = String(formData.get("role") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const role = typed ? (findPopularRole(typed)?.name ?? typed) : "";
  const session = await readSession(new Headers(await headers()));

  if (!session) redirect(role ? `/sign-up?role=${encodeURIComponent(role)}` : "/sign-up");
  // Unverified accounts can't save yet; onboarding sends them to verify first.
  if (!session.user.emailVerified) redirect(role ? `/onboarding?role=${encodeURIComponent(role)}` : "/onboarding");

  if (role) {
    const userId = session.user.id;
    await getDatabase().profile.upsert({
      where: { userId },
      create: { userId, targetRoleText: role },
      update: { targetRoleText: role },
    });
  }
  redirect(session.user.onboardingStep >= ONBOARDING_COMPLETE ? "/dashboard" : "/onboarding");
}
