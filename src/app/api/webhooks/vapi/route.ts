import { getInterviewProvider } from "@/lib/interview-provider";
import { WebhookAuthError } from "@/lib/interview-provider/types";
import { handleInterviewEvent } from "@/modules/interviews/webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const provider = getInterviewProvider();
  if (!provider) return new Response(null, { status: 503 });

  let event;
  try {
    event = await provider.parseWebhook(await request.text(), request.headers);
  } catch (error) {
    return new Response(null, { status: error instanceof WebhookAuthError ? 401 : 400 });
  }

  const results = await handleInterviewEvent(event);
  if (event.kind === "tools" && results) {
    const names = new Map(event.tools.map(({ id, name }) => [id, name]));
    return Response.json({ results: results.map((result) => ({ ...result, name: names.get(result.toolCallId) })) });
  }
  return Response.json({ ok: true });
}
