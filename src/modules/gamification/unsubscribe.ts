import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { getServerEnv } from "@/env";
import { getDatabase } from "@/lib/db";

function sign(userId: string) {
  return createHmac("sha256", getServerEnv().BETTER_AUTH_SECRET).update(`streak-unsub:${userId}`).digest("base64url");
}

/** A token for the streak-email unsubscribe link. It never expires: it can only turn emails off. */
export function unsubscribeToken(userId: string): string {
  return `${Buffer.from(userId).toString("base64url")}.${sign(userId)}`;
}

/** The user id a token was made for, or null when it isn't genuine. */
export function readUnsubscribeToken(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 300) return null;
  const [encodedId, signature, extra] = token.split(".");
  if (!encodedId || !signature || extra !== undefined) return null;
  const userId = Buffer.from(encodedId, "base64url").toString("utf8");
  if (!userId) return null;
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? userId : null;
}

export async function unsubscribeFromStreakEmails(token: unknown): Promise<boolean> {
  const userId = readUnsubscribeToken(token);
  if (!userId) return false;
  await getDatabase().user.updateMany({ where: { id: userId }, data: { streakEmails: false } });
  return true;
}
