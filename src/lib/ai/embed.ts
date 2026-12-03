import "server-only";

import { getOpenAI } from "./client";
import { EMBEDDING } from "./models";
import { recordAiUsage } from "./usage";

/**
 * Embed texts for the pgvector columns (skills, roles, job-post skills).
 * Returns one 1536-number vector per input, in input order.
 */
export async function embed(texts: string[], userId: string | null = null): Promise<number[][]> {
  const inputs = texts.map((text) => text.trim()).filter(Boolean);
  if (inputs.length !== texts.length) throw new Error("embed() was given an empty text.");
  if (inputs.length === 0) return [];

  const startedAt = performance.now();
  const response = await getOpenAI().embeddings.create({
    model: EMBEDDING.model,
    dimensions: EMBEDDING.dimensions,
    input: inputs,
  });

  await recordAiUsage({
    userId,
    feature: EMBEDDING.feature,
    model: EMBEDDING.model,
    inputTokens: response.usage.prompt_tokens,
    outputTokens: 0,
    latencyMs: Math.round(performance.now() - startedAt),
  });

  return response.data.toSorted((a, b) => a.index - b.index).map((item) => item.embedding);
}

/** Format a vector for raw SQL, e.g. `${toVectorLiteral(v)}::vector` in $queryRaw. */
export function toVectorLiteral(vector: number[]) {
  return `[${vector.join(",")}]`;
}
