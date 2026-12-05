import "server-only";

import { createHash } from "node:crypto";

import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";

import { getOpenAI } from "./client";
import { AI_FEATURES, type AiFeature } from "./models";
import { recordAiUsage } from "./usage";

/** The model answered but gave no usable structured output (refusal, cut off, or failed validation). */
export class AiOutputError extends Error {
  constructor(feature: AiFeature, reason: string) {
    super(`AI feature "${feature}" returned no usable output: ${reason}.`);
    this.name = "AiOutputError";
  }
}

type RunStructuredOptions<Schema extends z.ZodType> = {
  feature: AiFeature;
  /** Versioned prompt: the instructions plus a version string stored with the output. */
  prompt: { version: string; instructions: string };
  /** User-provided text (resume, job post…). Sent as data, never as instructions. */
  input: string;
  schema: Schema;
  /** Name the model sees for the output schema, e.g. "parsed_resume". */
  schemaName: string;
  /** Who the call is for, for AiUsage and OpenAI abuse monitoring. Null for system jobs. */
  userId: string | null;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Meter through the existing connection when the caller holds a transaction lock. */
  usageDb?: Pick<Prisma.TransactionClient, "aiUsage">;
};

/**
 * Run one AI feature with a typed, schema-validated result
 * (IMPLEMENTATION_PLAN.md § 6). Every call is metered in AiUsage, including
 * calls whose output turns out to be unusable.
 *
 * Throws AiUnavailableError without a key, AiOutputError when the output
 * is missing or invalid, and OpenAI's APIError for transport failures (which
 * Inngest retries).
 */
export async function runStructured<Schema extends z.ZodType>({
  feature,
  prompt,
  input,
  schema,
  schemaName,
  userId,
  maxOutputTokens,
  timeoutMs,
  usageDb,
}: RunStructuredOptions<Schema>): Promise<{ data: z.output<Schema>; model: string; promptVersion: string }> {
  const model = AI_FEATURES[feature].model;
  const startedAt = performance.now();

  const response = await getOpenAI().responses.parse({
    model,
    instructions: prompt.instructions,
    // Prompt-injection hygiene: the user's text is fenced and labelled as data.
    input: `<user_document>\n${input}\n</user_document>`,
    text: { format: zodTextFormat(schema, schemaName) },
    max_output_tokens: maxOutputTokens,
    // Resumes and job posts are personal data: don't keep them on OpenAI's side.
    store: false,
    safety_identifier: userId ? createHash("sha256").update(userId).digest("hex") : undefined,
  }, timeoutMs === undefined ? undefined : { timeout: timeoutMs, maxRetries: 0 });

  await recordAiUsage({
    userId,
    feature,
    model: response.model ?? model,
    inputTokens: response.usage?.input_tokens ?? 0,
    outputTokens: response.usage?.output_tokens ?? 0,
    latencyMs: Math.round(performance.now() - startedAt),
  }, usageDb);

  if (response.status === "incomplete") {
    throw new AiOutputError(feature, `cut off (${response.incomplete_details?.reason ?? "unknown reason"})`);
  }
  if (response.output_parsed == null) {
    throw new AiOutputError(feature, "the model refused or returned nothing");
  }

  // The SDK already parsed against the schema; validate again so transforms
  // and refinements that JSON Schema can't express still hold.
  const result = schema.safeParse(response.output_parsed);
  if (!result.success) throw new AiOutputError(feature, "the output failed validation");

  return { data: result.data, model, promptVersion: prompt.version };
}
