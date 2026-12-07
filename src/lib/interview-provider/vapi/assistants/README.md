# Vapi assistants

Set the Vapi values from `.env.example`. Create an HMAC server credential in Vapi with the same secret as `VAPI_WEBHOOK_SECRET`. Use the app's HTTPS base URL or a local HTTPS tunnel for `VAPI_SERVER_URL`; the webhook path is appended by the sync script. The JWT uses `BETTER_AUTH_URL` as the browser origin, which can differ from the tunnel URL.

Run `pnpm vapi:sync` after configuring the credential and whenever the assistant definitions change. It creates or updates the six saved assistants (technical, behavioral and job-specific, at 10 and 20 minutes) in the selected environment. Set the same `VAPI_ASSISTANT_ENV` in the app and the sync shell when using an override. Otherwise both use `VERCEL_ENV`, then `NODE_ENV`, with `development` as the local default. Configure OpenAI, Inngest and ImageKit for planning, settlement and private recording storage.

## Provisional voice setup

- **Transcription** uses Deepgram Nova-3 with `en-IN`. Compare it with Azure Indian English before finalizing the choice.
- **Speech** uses Azure `en-IN-NeerjaNeural`, a female Indian-English voice. Compare its clarity and latency with an Indian-English ElevenLabs voice from the Vapi Voice Library.
- **Conversation** uses `gpt-6-luna` (the same model as the app's other AI features) with short replies and server-provided questions.
- **Recording** uses MP3 mono, retrieved via Vapi's authenticated artifact endpoint.

The listening test and live webhook capture are pending. For the transcriber comparison, read the same two-minute passage on both assistants, including: “In React, I derived state from props. Kubernetes retried an idempotent operation after a pod restarted. I measured tail latency at the API gateway.” Check the transcripts for technical words, then compare voice pronunciation and time to first speech. Record the final settings and the comparison here. Add sanitized tool-call and end-report payloads from that run in `../__fixtures__/`.

Vapi's published usage rate of $0.05 per minute puts the hosting component at $2 for 40 minutes of free-plan calls. Deepgram, Azure and OpenAI charges are additional. Verify the combined cost in the Vapi call log after the first test call. [Vapi pricing](https://vapi.ai/pricing)
