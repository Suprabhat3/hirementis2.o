import type { InterviewLength, PracticeType } from "@/modules/interviews/config";

export type InterviewSpeaker = "INTERVIEWER" | "CANDIDATE";
export type NormalizedTurn = { speaker: InterviewSpeaker; text: string; startMs: number; endMs: number };
export type EndedCall = {
  providerCallId: string;
  startedAt: Date | null;
  endedAt: Date | null;
  endedReason: string;
  costCents: number | null;
  turns: NormalizedTurn[];
  recordingRef: string | null;
  raw: unknown;
};

export type StartableSession = {
  type: PracticeType;
  durationMin: InterviewLength;
  candidateName: string;
  targetRole: string;
  focus: string | null;
  callToken: string;
};

export type ClientStartConfig = {
  token: string;
  assistantId: string;
  variableValues: Record<string, string>;
};

export type ToolCall = { id: string; name: string; arguments: unknown };
export type ToolResult = { toolCallId: string } & ({ result: string } | { error: string });
/** `control` is an opaque, provider-specific handle that `endCall` uses to hang up a live call. */
export type CallIdentity = { callId: string; assistantId: string | null; callToken: string | null; control: string | null };
export type ProviderEvent =
  | { kind: "ignored" }
  | (CallIdentity & { kind: "started"; startedAt: Date | null })
  | (CallIdentity & { kind: "tools"; tools: ToolCall[] })
  | (CallIdentity & { kind: "ended"; report: EndedCall });

export class WebhookAuthError extends Error {}

export interface InterviewProvider {
  startConfig(session: StartableSession): Promise<ClientStartConfig>;
  parseWebhook(rawBody: string, headers: Headers): Promise<ProviderEvent>;
  normalizeEndReport(raw: unknown): EndedCall;
  fetchEndedCall(providerCallId: string): Promise<EndedCall | null>;
  /** Hang up a live call we didn't authorise (unknown, reused or expired call token). */
  endCall(call: CallIdentity): Promise<void>;
  downloadRecording(call: EndedCall): Promise<{ bytes: ArrayBuffer; mime: string } | null>;
}

export type Caption = { speaker: InterviewSpeaker; text: string; final: boolean };

export interface RoomConnection {
  start(config: ClientStartConfig): Promise<void>;
  stop(): void;
  setMuted(muted: boolean): void;
}

export type RoomEvents = {
  connected(): void;
  ended(): void;
  interviewerSpeaking(speaking: boolean): void;
  caption(caption: Caption): void;
  error(): void;
};
