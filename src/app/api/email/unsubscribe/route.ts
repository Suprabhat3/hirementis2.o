import { unsubscribeFromStreakEmails } from "@/modules/gamification/unsubscribe";

/**
 * RFC 8058 one-click unsubscribe, posted by mail clients from the
 * List-Unsubscribe header. People clicking the link in the email land on
 * /unsubscribe instead, which asks first (link scanners only GET).
 */
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const done = await unsubscribeFromStreakEmails(token);
  return new Response(null, { status: done ? 200 : 400 });
}
