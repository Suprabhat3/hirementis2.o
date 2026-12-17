/**
 * Which OpenAI model each AI feature uses, and what each model costs.
 * Change a model here, never at the call site (IMPLEMENTATION_PLAN.md § 6).
 */

/** Every AI feature key. Add a key here before calling runStructured with it. */
export const AI_FEATURES = {
  "resume.parse": { model: "gpt-6-luna" },
  "roadmap.questions": { model: "gpt-6-luna" },
  "roadmap.assess": { model: "gpt-6-luna" },
  "roadmap.plan": { model: "gpt-6-luna" },
  "library.dedupe": { model: "gpt-6-luna" },
  "library.unit": { model: "gpt-6-luna" },
  "library.verify": { model: "gpt-6-luna" },
  "task.personal": { model: "gpt-6-luna" },
  "task.grade": { model: "gpt-6-luna" },
  "roadmap.adapt": { model: "gpt-6-luna" },
  "interview.plan": { model: "gpt-6-luna" },
  "interview.feedback": { model: "gpt-6-luna" },
  "jd.parse": { model: "gpt-6-luna" },
  "resume.write": { model: "gpt-6-luna" },
  "resume.improve": { model: "gpt-6-luna" },
  "resume.tailor": { model: "gpt-6-luna" },
  "resume.ats": { model: "gpt-6-luna" },
  "resume.ats.public": { model: "gpt-6-luna" },
} as const satisfies Record<string, { model: string }>;

export type AiFeature = keyof typeof AI_FEATURES;

/**
 * Embeddings back the `vector(1536)` columns in prisma/schema.prisma, so the
 * model and dimensions must stay in step with them. Changing either means
 * re-embedding every stored row.
 */
export const EMBEDDING = {
  feature: "embeddings",
  model: "text-embedding-3-small",
  dimensions: 1536,
} as const;

/**
 * USD per one million tokens. With this unit, tokens × price is the cost in
 * micro-dollars, which is what AiUsage.costMicros stores.
 *
 * A model missing from this table is logged with a cost of 0 and a one-time
 * server warning. Copy the current prices from https://openai.com/api/pricing.
 */
export const MODEL_PRICES: Partial<Record<string, { input: number; output: number }>> = {
  "text-embedding-3-small": { input: 0.02, output: 0 },
  // "gpt-6-luna": { input: 0, output: 0 },  ← fill in from the pricing page
};
