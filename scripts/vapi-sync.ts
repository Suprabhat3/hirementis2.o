// @next/env is CommonJS, so Node's ESM loader only offers its default export.
import nextEnv from "@next/env";
import { VapiClient } from "@vapi-ai/server-sdk";
import { z } from "zod";

import { assistantEnvironment } from "../src/lib/interview-provider/vapi/assistants/names.ts";
import { listSavedAssistants } from "../src/lib/interview-provider/vapi/assistants/list.ts";
import { assistantDefinition } from "../src/lib/interview-provider/vapi/assistants/shared.ts";
import { INTERVIEW_LENGTHS, INTERVIEW_TYPES } from "../src/modules/interviews/config.ts";

const { loadEnvConfig } = nextEnv;

async function sync() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const settings = z.object({
    VAPI_PRIVATE_KEY: z.string().min(1),
    VAPI_CREDENTIAL_ID: z.uuid(),
    VAPI_SERVER_URL: z.url({ protocol: /^https$/ }),
  }).parse(process.env);
  const environment = z.string().regex(/^[a-z0-9-]{1,18}$/).parse(assistantEnvironment());
  const client = new VapiClient({ token: settings.VAPI_PRIVATE_KEY, maxRetries: 0 });
  const existing = await listSavedAssistants(client);

  for (const type of INTERVIEW_TYPES) {
    for (const length of INTERVIEW_LENGTHS) {
      const definition = assistantDefinition(environment, type, length, settings.VAPI_SERVER_URL, settings.VAPI_CREDENTIAL_ID);
      const matches = existing.filter(({ name }) => name === definition.name);
      if (matches.length > 1) throw new Error(`Multiple Vapi assistants named ${definition.name}. Resolve the duplicate before syncing.`);
      if (matches.length === 1) {
        await client.assistants.update({ id: matches[0].id, ...definition });
        console.log(`Updated ${definition.name}`);
      } else {
        await client.assistants.create(definition);
        console.log(`Created ${definition.name}`);
      }
    }
  }
}

sync().catch((error: unknown) => {
  // Avoid dumping a provider response with credential/configuration details into the terminal.
  console.error(error instanceof z.ZodError
    ? `Invalid Vapi configuration: ${error.issues.map((issue) => issue.path.join(".")).join(", ")}`
    : error instanceof Error && error.message.startsWith("Multiple Vapi assistants") ? error.message
      : "Vapi sync failed. Check your key, credential, webhook URL and assistant configuration.");
  process.exitCode = 1;
});
