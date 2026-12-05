"use server";

import { headers } from "next/headers";

import { getDatabase } from "@/lib/db";
import { readSession } from "@/modules/auth/session";

import { isValidTimeZone } from "./streak";
import { unsubscribeFromStreakEmails } from "./unsubscribe";

/** Saves the browser's timezone so streak days follow the user's own midnight (docs/PHASE_6_PLAN.md § 4.4). */
export async function saveTimezone(timeZone: string): Promise<void> {
  if (typeof timeZone !== "string" || !isValidTimeZone(timeZone)) return;
  const session = await readSession(new Headers(await headers()));
  if (!session) return;
  await getDatabase().user.updateMany({
    where: { id: session.user.id, timezone: { not: timeZone } },
    data: { timezone: timeZone },
  });
}

export type UnsubscribeState = { done?: boolean; error?: string };

/** The confirm button on /unsubscribe. No sign-in: the signed token is the proof. */
export async function confirmUnsubscribe(token: string): Promise<UnsubscribeState> {
  return (await unsubscribeFromStreakEmails(token))
    ? { done: true }
    : { error: "This link isn't valid. Open the latest reminder email and use its link." };
}
