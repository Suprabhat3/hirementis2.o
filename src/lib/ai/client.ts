import "server-only";

import OpenAI from "openai";

import { getServerEnv } from "@/env";
import { warnOnce } from "@/lib/warn-once";

let client: OpenAI | undefined;

/** Thrown when an AI feature is used without OPENAI_API_KEY. Callers show a "not available yet" message. */
export class AiUnavailableError extends Error {
  constructor() {
    super("AI features are not available: OPENAI_API_KEY is not set.");
    this.name = "AiUnavailableError";
  }
}

export function isAiConfigured() {
  return Boolean(getServerEnv().OPENAI_API_KEY);
}

/** The shared OpenAI client. Throws AiUnavailableError (and warns once) when no key is set. */
export function getOpenAI() {
  const apiKey = getServerEnv().OPENAI_API_KEY;
  if (!apiKey) {
    warnOnce("ai", "[ai] OPENAI_API_KEY is not set, so AI features are turned off. Set it in .env to use them.");
    throw new AiUnavailableError();
  }
  return (client ??= new OpenAI({ apiKey }));
}
