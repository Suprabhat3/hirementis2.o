import type { VapiClient } from "@vapi-ai/server-sdk";

export async function listSavedAssistants(client: VapiClient) {
  const limit = 100;
  const assistants = await client.assistants.list({ limit });
  let page = assistants;
  while (page.length === limit) {
    const oldest = page.map(({ createdAt }) => createdAt).sort()[0];
    page = await client.assistants.list({ limit, createdAtLt: oldest });
    assistants.push(...page);
  }
  return assistants;
}
