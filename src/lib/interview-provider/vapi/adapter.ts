import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { VapiClient } from "@vapi-ai/server-sdk";
import { SignJWT } from "jose";
import { z } from "zod";

import { START_KEY_MINUTES } from "@/modules/interviews/config";
import { WebhookAuthError, type CallIdentity, type EndedCall, type InterviewProvider, type StartableSession } from "../types";
import { assistantEnvironment, assistantName } from "./assistants/names";
import { listSavedAssistants } from "./assistants/list";
import { artifactSchema, normalizeEndReport, parseDate } from "./normalize";

const variables = z.record(z.string(), z.unknown());
const overrides = z.object({ variableValues: variables.nullish() }).nullish();
const webhookSchema = z.object({
  message: z.object({
    type: z.string(),
    status: z.string().optional(),
    call: z.object({
      id: z.string().min(1),
      assistantId: z.string().nullish(),
      assistantOverrides: overrides,
      artifact: artifactSchema.nullish(),
      monitor: z.object({ controlUrl: z.string().nullish() }).nullish(),
    }).loose().optional(),
    assistant: z.object({ id: z.string().nullish() }).nullish(),
    artifact: artifactSchema.nullish(),
    assistantOverrides: overrides,
    variableValues: variables.nullish(),
    toolCallList: z.array(z.object({
      id: z.string().min(1),
      function: z.object({ name: z.string(), arguments: z.unknown() }),
    })).optional(),
  }).loose(),
});

const API = "https://api.vapi.ai";
const WEBHOOK_WINDOW_MS = 5 * 60_000;
const ASSISTANT_CACHE_MS = 5 * 60_000;
type VapiSettings = { privateKey: string; orgId: string; webhookSecret: string; origins: string[] };

/** Only Vapi hosts get the private key or a control request. */
function isVapiUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "vapi.ai" || url.hostname.endsWith(".vapi.ai"));
  } catch {
    return false;
  }
}

export class VapiProvider implements InterviewProvider {
  private readonly assistants = new Map<string, { id: string; expires: number }>();
  private readonly client: VapiClient;

  constructor(private readonly settings: VapiSettings) {
    this.client = new VapiClient({ token: settings.privateKey, timeoutInSeconds: 15, maxRetries: 0 });
  }

  private request(path: string) {
    return fetch(`${API}${path}`, {
      headers: { Authorization: `Bearer ${this.settings.privateKey}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  }

  private async assistantId(session: StartableSession) {
    const name = assistantName(assistantEnvironment(), session.type, session.durationMin);
    const cached = this.assistants.get(name);
    if (cached && cached.expires > Date.now()) return cached.id;
    const assistants = await listSavedAssistants(this.client);
    const matches = assistants.filter((assistant) => assistant.name === name);
    if (matches.length !== 1) throw new Error(`Expected one Vapi assistant named ${name}. Run pnpm vapi:sync.`);
    const id = matches[0].id;
    this.assistants.set(name, { id, expires: Date.now() + ASSISTANT_CACHE_MS });
    return id;
  }

  async startConfig(session: StartableSession) {
    const assistantId = await this.assistantId(session);
    const token = await new SignJWT({
      orgId: this.settings.orgId,
      token: {
        tag: "public",
        restrictions: { allowedOrigins: this.settings.origins, allowedAssistantIds: [assistantId] },
      },
    }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${START_KEY_MINUTES}m`)
      .sign(new TextEncoder().encode(this.settings.privateKey));

    return {
      token, assistantId,
      variableValues: {
        candidateName: session.candidateName,
        targetRole: session.targetRole,
        focus: session.focus ?? "behavioral skills",
        minutes: String(session.durationMin),
        callToken: session.callToken,
      },
    };
  }

  async parseWebhook(rawBody: string, headers: Headers) {
    const timestamp = headers.get("x-timestamp") ?? "";
    const signature = headers.get("x-signature") ?? "";
    // Vapi documents a Unix timestamp; accept seconds or milliseconds until a live call confirms which.
    const sentAt = /^\d{10}$/.test(timestamp) ? Number(timestamp) * 1000 : /^\d{13}$/.test(timestamp) ? Number(timestamp) : NaN;
    if (Number.isNaN(sentAt) || Math.abs(Date.now() - sentAt) > WEBHOOK_WINDOW_MS ||
      !/^[a-f\d]{64}$/i.test(signature)) throw new WebhookAuthError();
    const expected = createHmac("sha256", this.settings.webhookSecret).update(`${timestamp}.${rawBody}`).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) throw new WebhookAuthError();

    const payload = JSON.parse(rawBody) as { message: unknown };
    const { message } = webhookSchema.parse(payload);
    const call = message.call;
    if (!call) return { kind: "ignored" } as const;
    const callToken = message.artifact?.variableValues?.callToken ?? call.artifact?.variableValues?.callToken
      ?? call.assistantOverrides?.variableValues?.callToken ?? message.assistantOverrides?.variableValues?.callToken
      ?? message.variableValues?.callToken;
    const identity = {
      callId: call.id,
      assistantId: call.assistantId ?? message.assistant?.id ?? null,
      callToken: typeof callToken === "string" ? callToken : null,
      control: isVapiUrl(call.monitor?.controlUrl) ? call.monitor.controlUrl : null,
    };
    if (message.type === "status-update" && message.status === "in-progress") {
      return { ...identity, kind: "started", startedAt: parseDate(message.startedAt ?? call.startedAt) } as const;
    }
    if (message.type === "tool-calls") {
      const tools = (message.toolCallList ?? []).map(({ id, function: fn }) => ({ id, ...fn }));
      return { ...identity, kind: "tools", tools } as const;
    }
    if (message.type === "end-of-call-report") {
      // Keep the original signed payload, including any fields that the normalizer does not read.
      const raw = payload.message;
      return { ...identity, kind: "ended", report: normalizeEndReport(raw) } as const;
    }
    return { kind: "ignored" } as const;
  }

  normalizeEndReport = normalizeEndReport;

  async fetchEndedCall(providerCallId: string) {
    const response = await this.request(`/call/${encodeURIComponent(providerCallId)}`);
    if (!response.ok) throw new Error(`Vapi call lookup failed (HTTP ${response.status}).`);
    const call: unknown = await response.json();
    const status = z.object({ status: z.string() }).parse(call).status;
    return status === "ended" ? normalizeEndReport(call) : null;
  }

  async endCall(call: CallIdentity) {
    if (!isVapiUrl(call.control)) return;
    const response = await fetch(call.control, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "end-call" }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Vapi end-call failed (HTTP ${response.status}).`);
  }

  async downloadRecording(call: EndedCall) {
    // Prefer the recording URL from the report; fall back to the call's mono-recording download.
    if (isVapiUrl(call.recordingRef)) {
      const response = await fetch(call.recordingRef, { signal: AbortSignal.timeout(60_000), cache: "no-store" });
      if (response.ok) return { bytes: await response.arrayBuffer(), mime: response.headers.get("content-type") ?? "audio/mpeg" };
    }
    const response = await this.request(`/call/${encodeURIComponent(call.providerCallId)}/mono-recording`);
    if (!response.ok) {
      if (response.status === 404 && !call.recordingRef) return null;
      throw new Error(`Vapi recording download failed (HTTP ${response.status}).`);
    }
    return { bytes: await response.arrayBuffer(), mime: response.headers.get("content-type") ?? "audio/mpeg" };
  }
}
