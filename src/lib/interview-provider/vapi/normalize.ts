import { z } from "zod";

import type { EndedCall, InterviewSpeaker } from "../types";

const messageSchema = z.object({
  role: z.string(),
  message: z.string().optional(),
  secondsFromStart: z.number().optional(),
  time: z.number().optional(),
  // Epoch ms when the speaker stopped (verify against the saved fixture). Gives real
  // speaking time for delivery metrics instead of "until the next turn began".
  endTime: z.number().optional(),
});

export const artifactSchema = z.object({
  messages: z.array(z.unknown()).optional(),
  recordingUrl: z.string().nullish(),
  recording: z.object({
    mono: z.object({ combinedUrl: z.string().nullish() }).nullish(),
  }).nullish(),
  variableValues: z.record(z.string(), z.unknown()).nullish(),
}).loose();

const documentSchema = z.object({
  id: z.string().min(1).optional(),
  call: z.object({ id: z.string().min(1) }).loose().optional(),
  startedAt: z.string().nullish(),
  endedAt: z.string().nullish(),
  endedReason: z.string().nullish(),
  cost: z.number().nonnegative().nullish(),
  artifact: artifactSchema.nullish(),
  recordingUrl: z.string().nullish(),
}).loose();

export function parseDate(value: unknown) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function normalizeEndReport(raw: unknown): EndedCall {
  const event = documentSchema.parse(raw);
  const call = event.call ? documentSchema.partial().parse(event.call) : undefined;
  const providerCallId = call?.id ?? event.id;
  if (!providerCallId) throw new Error("Vapi call id is missing.");

  const startedAt = parseDate(event.startedAt ?? call?.startedAt);
  const endedAt = parseDate(event.endedAt ?? call?.endedAt);
  const durationMs = startedAt && endedAt ? Math.max(0, +endedAt - +startedAt) : null;
  const artifact = event.artifact ?? call?.artifact;
  const cost = event.cost ?? call?.cost;
  const turns = (artifact?.messages ?? []).flatMap((value) => {
    const { data } = messageSchema.safeParse(value);
    if (!data?.message?.trim()) return [];
    const speaker: InterviewSpeaker | null = data.role === "user" ? "CANDIDATE"
      : data.role === "bot" || data.role === "assistant" ? "INTERVIEWER" : null;
    if (!speaker) return [];
    const offset = data.secondsFromStart !== undefined ? data.secondsFromStart * 1000
      : data.time !== undefined && startedAt ? data.time - +startedAt : 0;
    const startMs = Math.max(0, Math.round(Math.min(offset, durationMs ?? offset)));
    const spokenMs = data.time !== undefined && data.endTime !== undefined && data.endTime >= data.time
      ? Math.round(data.endTime - data.time) : null;
    return [{ speaker, text: data.message.trim(), startMs, spokenMs }];
  }).sort((a, b) => a.startMs - b.startMs);

  return {
    providerCallId, startedAt, endedAt,
    endedReason: event.endedReason ?? call?.endedReason ?? "unknown",
    costCents: cost == null ? null : Math.round(cost * 100),
    turns: turns.map(({ spokenMs, ...turn }, index) => {
      const nextStart = turns[index + 1]?.startMs ?? durationMs ?? turn.startMs;
      // A real end never runs past the next turn; without one, the turn lasts until the next.
      return { ...turn, endMs: spokenMs === null ? nextStart : Math.max(turn.startMs, Math.min(turn.startMs + spokenMs, nextStart)) };
    }),
    recordingRef: artifact?.recordingUrl ?? artifact?.recording?.mono?.combinedUrl ?? event.recordingUrl ?? call?.recordingUrl ?? null,
    raw,
  };
}
