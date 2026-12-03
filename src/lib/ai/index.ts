// Every OpenAI call goes through here (IMPLEMENTATION_PLAN.md § 6).
export { AiUnavailableError, isAiConfigured } from "./client";
export { embed, toVectorLiteral } from "./embed";
export { AI_FEATURES, type AiFeature } from "./models";
export { AiOutputError, runStructured } from "./run-structured";
