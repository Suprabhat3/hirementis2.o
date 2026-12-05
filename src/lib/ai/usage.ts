import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/lib/db";
import { warnOnce } from "@/lib/warn-once";

import { MODEL_PRICES } from "./models";

type UsageRecord = {
  userId?: string | null;
  feature: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

/** Cost in micro-dollars (millionths of a USD) for the given token counts. */
export function costMicros(model: string, inputTokens: number, outputTokens: number) {
  const price = MODEL_PRICES[model];
  if (!price) {
    warnOnce(
      `ai-price:${model}`,
      `[ai] No price set for "${model}", so its AI usage is logged at cost 0. Add it to MODEL_PRICES in src/lib/ai/models.ts.`,
    );
    return 0;
  }
  return Math.round(inputTokens * price.input + outputTokens * price.output);
}

/** A caller enforcing quotas in a transaction needs the meter write to succeed. */
export async function recordAiUsage(usage: UsageRecord, transaction?: Pick<Prisma.TransactionClient, "aiUsage">) {
  const data = {
    userId: usage.userId ?? null,
    feature: usage.feature,
    model: usage.model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    costMicros: costMicros(usage.model, usage.inputTokens, usage.outputTokens),
    latencyMs: usage.latencyMs,
  };
  if (transaction) {
    await transaction.aiUsage.create({ data });
    return;
  }
  // Existing features keep going when observational metering fails.
  try {
    await getDatabase().aiUsage.create({ data });
  } catch (error) {
    console.error(`[ai] Could not record usage for ${usage.feature}.`, error);
  }
}
