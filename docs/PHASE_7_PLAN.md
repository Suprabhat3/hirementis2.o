# Phase 7 — AI Mock Interviews (Vapi): build plan

Expands Phase 7 of [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (§ 5.9, § 7, § 9) into something we can build from. Where the two disagree, this doc is newer.

**Done when** (from the main plan):
- A user completes a live voice interview started from a roadmap item.
- The session, transcript and recording are stored.
- Exactly one credit is used.

Feedback reports are **Phase 8**. Phase 7 ends with a saved interview and its transcript.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Provider | **Vapi**, behind our own `InterviewProvider` interface (§ 4). Nothing after the call reads Vapi data directly, so a later LiveKit or in-house stack replaces only the adapter and the room's event source. |
| Hosting | **Vercel, serverless only.** Everything Vapi sends reaches our server as short webhooks, and nothing holds a connection open during the call. Long or slow work goes to Inngest. |
| Interview types | **Technical (topic) and Behavioral** first. HR, system design and mixed come later; they're new prompts on the same pipeline. JD and company interviews are Phase 9. |
| Length | **10 or 20 minutes**, chosen by the user. The free plan's 20-minute cap stays in `PLAN_LIMITS`. |
| Recording | **Vapi's audio recording only.** The candidate's camera shows live in the room but is **not recorded**. The mono audio is copied to ImageKit (private). `InterviewSession.videoFileId` stays unused. |
| Entry points | A **completed roadmap item** suggests a topic interview. Also the **/interviews** page (choose type, topic and length; see history) and a **dashboard card** for the suggested interview. Every entry point shows the credit cost first. |
| Interviewer on screen | **A stylised Sage Clay character** in short video loops: one or two "speaking" takes and one "listening" take, crossfaded on Vapi's speech events. The loops aren't lip-synced to the actual voice. DESIGN.md's "never a human face" rule is replaced by this ([asset brief](assets/interviewer.md)). |
| Users | Mostly **Indian English** speakers. The transcriber and voice are chosen by a listening test (§ 6) and kept in the repo's assistant config. |
| Browser auth | **Server-issued short-lived Vapi public JWT** (§ 4.3), restricted to our assistants and origin. No long-lived public key is shipped in the page. |

---

## 2. What the Vapi docs changed (checked 2026-12-05)

Checked against docs.vapi.ai. Items marked *verify* are confirmed in step 1 of the build (§ 9) against a real call.

1. **Restricted public keys and JWTs only accept `variableValues` as overrides on web calls.** So a call can't set `maxDurationSeconds` itself. We create **one saved assistant per type × length**: `technical-10`, `technical-20`, `behavioral-10`, `behavioral-20`. All four are generated from one definition per type.
2. **Server credentials are attached only to server URLs saved on the assistant**, not ones passed in per-call overrides (for orgs created after 2026-09-23). The webhook URL and an **HMAC credential** (`x-signature`, `x-timestamp`, sha256 hex over `{timestamp}.{body}`) live on the saved assistants.
3. **Tool calls:** `message.type: "tool-calls"` with `toolCallList: [{ id, function: { name, arguments } }]`. We must answer HTTP 200 with `{ results: [{ toolCallId, result: "<string>" }] }`, or `error` instead of `result`. The timeout is 20 s by default.
4. **End-of-call report:**
   - `endedReason`, `startedAt`, `endedAt`, `cost`, `costs[]`;
   - `artifact.messages[]` (`role`, `message`, `time`, `secondsFromStart`), `artifact.recordingUrl` (private), `artifact.variableValues`.
   - There's no `durationSeconds`; we compute it from the start and end times.
   - It's sent **once, with no retry** by default. We add `server.backoffPlan` retries *and* reconcile (§ 5.5).
5. Setting `serverMessages` replaces the default list, so it must include `end-of-call-report`. Ours is `["tool-calls", "status-update", "end-of-call-report"]`.
6. Vapi won't call `localhost`. Local development needs a tunnel (`cloudflared` or `ngrok`) and its own assistants (§ 4.4).

---

## 3. Data model changes (one migration)

`InterviewSession` and its children exist but have never been written to.

```prisma
enum InterviewStatus {
  PLANNING     // credit reserved, interview.plan job running
  READY        // plan written; lobby can start the call
  IN_PROGRESS  // our webhook saw the call start
  PROCESSING   // call ended; saving transcript and recording (Phase 8 adds the report here)
  COMPLETED
  ABANDONED    // never started (cancelled or stale), credit refunded
  FAILED       // plan or call failed, credit refunded
}

model InterviewSession {
  // …existing fields
  durationMin   Int                 // 10 | 20
  focus         String?             // topic title for TECHNICAL (from the roadmap item or typed)
  callToken     String?   @unique   // one-time token from /start, matched by the webhook (§ 4.3)
  questionIndex Int       @default(0) // next question in plan (get_next_question)
  endedReason   String?             // Vapi endedReason, kept raw
  connectedSec  Int?                // endedAt − startedAt
  failureReason String?             // shown on the session page
}
```

- `rawEndReport Json?`, `providerCallId @unique`, `costCents`, `audioFileId`, `InterviewTurn` and `InterviewArtifact` (`kind: "NOTE"`) are used as they are.
- The credit is the `CreditUse` row with `kind: INTERVIEW, refId: session.id` (Phase 3).
- A partial unique index allows **one open session per user** (`status IN ('PLANNING','READY','IN_PROGRESS')`).
- `XpReason.INTERVIEW_COMPLETED` already exists (Phase 6).

---

## 4. Provider layer

### 4.1 Interface (`src/lib/interview-provider/types.ts`)

```ts
interface InterviewProvider {
  /** What the browser needs to start the call: a short-lived token, the assistant, and variables. */
  startConfig(session: StartableSession): Promise<ClientStartConfig>;
  /** Verify the raw request and parse it into our events (tool call, call started, call ended). */
  parseWebhook(rawBody: string, headers: Headers): Promise<ProviderEvent>;
  /** Fetch an ended call when its webhook never came (reconciliation). */
  fetchEndedCall(providerCallId: string): Promise<EndedCall | null>;
  /** The call's audio, for copying to our storage. */
  downloadRecording(call: EndedCall): Promise<{ bytes: ArrayBuffer; mime: string } | null>;
}

type NormalizedTurn = { speaker: "INTERVIEWER" | "CANDIDATE"; text: string; startMs: number; endMs: number };
type EndedCall = { providerCallId: string; startedAt: Date | null; endedAt: Date | null; endedReason: string;
                   costCents: number | null; turns: NormalizedTurn[]; recordingRef: string | null; raw: unknown };
```

The browser side is a matching small interface, `RoomConnection` (`start`, `stop`, `setMuted`, plus events `connected`, `ended`, `interviewerSpeaking(boolean)`, `caption({ speaker, text, final })`, `error`). The room component only knows `RoomConnection`; `vapi-room.ts` implements it with `@vapi-ai/web`.

### 4.2 Assistants in the repo (`src/lib/interview-provider/vapi/assistants/`)

- One definition per type: the system prompt, first message, model, transcriber, voice, tools, `endCallPhrases` and `silenceTimeoutSeconds` (*verify field names*), `artifactPlan.recordingEnabled: true`, `serverMessages`, server URL plus credential, and `backoffPlan`.
- Each type is expanded to **10 and 20 minute variants** (`maxDurationSeconds` 600 or 1200, *verify name*). The prompts take `{{candidateName}}`, `{{targetRole}}`, `{{focus}}`, `{{minutes}}` and `{{callToken}}` from `variableValues`.
- **The question plan is not in the prompt.** The interviewer fetches questions one at a time with `get_next_question`, so the plan and rubric stay on our server.
- `scripts/vapi-sync.ts` (`pnpm vapi:sync`) creates or updates the assistants by name, `hm-<env>-<type>-<minutes>`, through `@vapi-ai/server-sdk`. The server looks assistant ids up by name at runtime and caches them. There are no ids to copy into `.env`.

### 4.3 Starting a call safely

1. The lobby's **Start** button calls the `startInterview(sessionId)` server action. It requires the owner, `status: READY`, and the credit still `RESERVED`.
2. It writes a fresh random `callToken` to the session. Then it returns:
   - a **public JWT** signed with `VAPI_PRIVATE_KEY` (HS256, `tag: "public"`, `orgId`, expiring in **10 minutes**, restricted to our assistant ids and app origin);
   - the assistant id for this type and length;
   - the `variableValues`, including `callToken`.
3. The browser runs `new Vapi(jwt).start(assistantId, { variableValues })` (*verify the overrides argument*).
4. **The webhook binds the call.** The first `status-update` (`in-progress`) or `tool-calls` event must carry a `callToken` matching a `READY` or `IN_PROGRESS` session whose `providerCallId` is null or equal to this call. It sets `providerCallId`, `status: IN_PROGRESS` and `startedAt`, and clears `callToken` (single use).
   - Events from unknown calls get tool errors ("This interview isn't valid"), and the prompt tells the interviewer to end the call when that happens.
   - Ending such a call from the server through the call's control URL is a stretch goal (*verify*). The JWT's 10-minute expiry and assistant restriction already limit misuse.

### 4.4 Environment

`VAPI_PRIVATE_KEY`, `VAPI_ORG_ID`, `VAPI_WEBHOOK_SECRET` (the HMAC credential's secret), `VAPI_CREDENTIAL_ID`, and `VAPI_SERVER_URL` (public base URL for the sync script; a tunnel URL in local dev). All are optional in `src/env.ts`, like OpenAI. Without them the interviews page says "Interviews aren't available right now" and no credit is reserved.

---

## 5. Lifecycle

### 5.1 Create (`createInterview` server action)

- Input: type (`TECHNICAL` | `BEHAVIORAL`), length (10 | 20), and for technical a focus: a roadmap item id (in progress or completed, on the active roadmap) or a typed topic (≤ 80 chars).
- In one transaction:
  - lock the user;
  - refuse if an open session exists;
  - `reserveCredit(INTERVIEW)` (it throws with the reset date when none are left);
  - create the session as `PLANNING` with `durationMin`, `focus` and `roadmapItemId`.
- Then send `interview/plan.requested` and redirect to `/interviews/[id]`.

### 5.2 Plan (`interview.plan`, Inngest job `interview-plan`)

- **Input document:**
  - type, minutes, target role, profile summary and the user's skill snapshot;
  - for a roadmap item: the module title and outline, and the user's weak points from that item's graded attempts (improvements and missed quiz questions);
  - for behavioral: experiences and projects.
- **Output** (`interviewPlanSchema`): `{ opening, questions: [{ id, prompt, why, followUps: string[], rubric: string[], minutes }], closing }`. A 10-minute interview gets 3–4 questions; a 20-minute one gets 6–8. The minutes must sum to the interview length or less.
- On success the session becomes `READY`. If the AI is unavailable, or after retries, it becomes `FAILED` with `refundFailedCredit` and a visible reason.
- `models.ts` gets an `interview.plan` entry. Usage is logged like every AI call.

### 5.3 During the call (webhook `POST /api/webhooks/vapi`)

The route reads the raw body, `parseWebhook` verifies the HMAC and timestamp (rejecting anything older than 5 minutes), then it dispatches. It answers within a few hundred ms; nothing slow runs inline.

| Event | Handling |
|---|---|
| `status-update` in-progress | Bind the call (§ 4.3). Schedule reconciliation: send `interview/started` (§ 5.5). |
| `tool-calls` → `get_next_question` | Under a row lock, return `questions[questionIndex]` and increment the index. The result is a JSON string: `{ number, total, prompt, followUps, rubric, minutesLeft }`. Once the questions run out, it returns `{ done: true, instruction: "Thank them, give the closing, then end the call." }`. |
| `tool-calls` → `record_answer_note` | Args: `{ questionId, note, covered: string[] }`. Saved as an `InterviewArtifact` (`kind: "NOTE"`, `atMs`). Phase 8 reads these. |
| Ending | Vapi's built-in **end call** tool (`endCallFunctionEnabled`, *verify*), plus `maxDurationSeconds` as the hard cap. We don't run our own `end_interview` tool. |
| `end-of-call-report` | Store `rawEndReport`, set `status: PROCESSING` (idempotent on `providerCallId`), and send `interview/call.ended`. |

### 5.4 After the call (Inngest `interview-finish`, keyed by session, idempotent)

1. **Normalise:** `artifact.messages` becomes `InterviewTurn` rows. `bot`/`assistant` → INTERVIEWER, `user` → CANDIDATE, system and tool messages are skipped. Times come from `secondsFromStart`, and `endMs` is the next turn's start or the call end. A fixture from the first real call is saved under `src/lib/interview-provider/vapi/__fixtures__/` to pin the shape.
2. **Recording:** download through the provider (private key) and upload to ImageKit `recordings/` (private) as `audioFileId`. Ask Vapi for mp3 if `recordingFormat` allows (*verify*), since wav is about 38 MB per 20 minutes. If the copy fails, the step retries; after that the session still completes, without audio.
3. **Credit**, from `connectedSec = endedAt − startedAt`:

   | Case | Credit |
   |---|---|
   | `endedReason` is a provider or pipeline failure (`pipeline-error-*`, `*vapifault*`, `worker-*`, `assistant-request-*`), or the call never connected | `refundFailedCredit`, at any length |
   | `connectedSec ≥ 120` | `chargeCredit` |
   | shorter, ended by the user, the assistant or silence | `settleEndedEarly` (refunded once per window, otherwise charged) |

4. **XP and streak** when the credit was charged and `connectedSec ≥ 120`: `recordProgress(INTERVIEW_COMPLETED, refId: sessionId, 100 XP, activity: true)`. That counts as a streak day, as Phase 6 planned.
5. **Status:** `COMPLETED`, with `endedAt`, `connectedSec`, `costCents` and `endedReason`. A provider failure becomes `FAILED` with "The call dropped on our side. Your credit was given back." Phase 8 adds report generation between steps 4 and 5.

### 5.5 Failure paths

- **Webhook never arrives:** on `interview/started`, Inngest sleeps for `durationMin + 10` minutes. If the session is still `IN_PROGRESS`, it fetches the call with `fetchEndedCall` and runs 5.4. If Vapi still reports the call as live, it waits once more.
- **Never started:** a session can be **cancelled** from the lobby, which makes it `ABANDONED` and refunds the credit. The existing `credits/release-stale` job (120 minutes) refunds a forgotten reservation; it's extended to set the session `ABANDONED` when it's `PLANNING` or `READY`. The lobby tells the user "Start within 2 hours."
- **Browser can't connect** (mic denied or network): the session stays `READY` and the lobby offers **Try again**, which issues a new token. A call Vapi ended for missing mic permission is a failure, so it's refunded.
- **Page reload mid-call:** a Vapi web call can't be rejoined. The room shows "This call was interrupted", and the session is settled by 5.4 when the report or reconciliation arrives.

---

## 6. Voice and transcription for Indian English

This is a short listening test in build step 3, done once and recorded in the assistant definitions:

- **Transcriber:** Deepgram `nova-3` with `en-IN`, versus Azure `en-IN` (*verify option names*). Read the same 2-minute script with technical words (React, Kubernetes, idempotent) in an Indian accent. Pick on word accuracy, especially for tech terms.
- **Voice:** two or three Indian-English voices (ElevenLabs and Azure `en-IN` neural). Pick on clarity at normal speed and on latency.
- **Model:** a fast OpenAI chat model from Vapi's supported list, keeping replies short. It's configured per assistant, not hard-coded in prompts.
- Record the choice and why in `assistants/README.md`.

---

## 7. Routes and UI

Follows DESIGN.md › Interview call (dark clay frame, "You" camera tile, paper caption strip, coral live chip, a toolbar of dark keys). Every key has a **visible text label**, so nothing is icon-only.

| Route | Purpose |
|---|---|
| `/interviews` | History (type, focus, date, length, status) and **New interview**: type, then focus (roadmap item picker or typed topic, technical only), then length. Shows "Uses 1 interview credit · N left · resets …". When credits are out, it explains when they come back. |
| `/interviews/[id]` | Renders by status. **PLANNING:** "Preparing your interview" (auto-refresh). **READY:** lobby. **IN_PROGRESS:** room, or "interrupted" after a reload. **PROCESSING:** "Saving your interview". **COMPLETED:** summary and transcript ("Your feedback report arrives in a later update" until Phase 8). **FAILED/ABANDONED:** the reason and the credit note. |
| `POST /api/webhooks/vapi` | § 5.3 |

**Lobby:**
- a mic check with a live level bar (`getUserMedia` audio);
- an optional camera preview;
- details: type, focus, length, "audio is recorded and transcribed";
- a required consent checkbox;
- **Start interview** (pine) and **Cancel and get my credit back** (quiet).

**Room:**
- **Interviewer tile:** the clay character. The `listening` loop plays by default; `interviewerSpeaking(true)` crossfades to a `speaking` take (150 ms opacity), alternating takes so it doesn't repeat. Both videos are preloaded, muted, `playsInline` and looped, with posters. Under `prefers-reduced-motion`, it shows the poster with a "Speaking" / "Listening" label.
- **"You" tile:** the camera, if allowed. It's never recorded.
- **Caption strip:** the last final line plus the live partial, with a toggle.
- **Status chip:** "Live · 08:12 left". The client timer is for display only; Vapi's max duration is the real cap.
- **Toolbar:** Mute or Unmute (`aria-pressed`), Captions, **End interview** (coral, with a confirm).

**Entry points:**
- **Item page, when COMPLETED:** a "Practice a topic interview on {module}" card linking to `/interviews/new?item=…`.
- **Dashboard:** "Suggested interview", the most recently completed item with no interview yet, with the credits line. If there's no such item, nothing shows.

---

## 8. Code layout

```
src/lib/interview-provider/
  types.ts                 InterviewProvider, RoomConnection, NormalizedTurn, EndedCall, ProviderEvent
  index.ts                 getInterviewProvider() (Vapi for now)
  vapi/
    adapter.ts             server: JWT, webhook verify/parse, fetch call, recording
    room.ts                client: RoomConnection over @vapi-ai/web
    assistants/            technical.ts, behavioral.ts, shared.ts, README.md
    __fixtures__/          a real end-of-call report (after build step 1)
scripts/vapi-sync.ts
src/lib/ai/prompts/interview-plan.ts, src/lib/ai/schemas/interview.ts
src/modules/interviews/
  config.ts                lengths, question counts, XP, reconciliation delays
  actions.ts               createInterview, startInterview, cancelInterview
  queries.ts               list, session view, suggested interview
  plan-job.ts              interview-plan
  webhook.ts               event handlers (bind, tools, end)
  finish-job.ts            interview-finish + reconciliation
src/app/interviews/        page.tsx, new form, [id]/page.tsx, lobby.tsx, room.tsx
src/app/api/webhooks/vapi/route.ts
src/components/interview/  interviewer-tile, caption-strip, call-toolbar, mic-check
public/interview/          the clips and posters (asset brief)
```

Changed:
- `credits/release-stale-job` sets sessions `ABANDONED`.
- `inngest/events.ts` and `functions.ts`.
- `env.ts`.
- `models.ts`.
- The item page and dashboard get the suggestion cards.
- `DESIGN.md` gets the interviewer rule.

Packages are added with pnpm: `@vapi-ai/web`, `@vapi-ai/server-sdk`, and `jose` for the JWT (HS256).

---

## 9. Build order

1. **Spike (needs your Vapi account):**
   - create one test assistant by hand;
   - run a real web call through a tunnel;
   - save the `end-of-call-report` and `tool-calls` payloads as fixtures;
   - confirm every *verify* item in § 2 to § 5.
2. Migration and schema. Env vars. Provider types and the Vapi adapter (JWT, HMAC verify, parse, fetch, recording).
3. Assistant definitions, `vapi:sync`, and the Indian English voice and transcriber test (§ 6).
4. The `interview.plan` prompt, schema and job, and the create/cancel actions.
5. The webhook route and handlers. The finish job and reconciliation. Credits, XP and the stale-release hook.
6. UI: `/interviews`, the session page, lobby, room and interviewer tile, and the suggestion cards.
7. Static checks (`tsc`, lint) and a plan review against this doc. Then the manual checklist with a real call.

---

## 10. Manual test checklist

- [ ] With no Vapi env vars, `/interviews` says interviews aren't available and reserves nothing.
- [ ] Create a technical interview from a completed item: the credit shows as reserved, then the session goes PLANNING → READY.
- [ ] Cancel in the lobby: the session is ABANDONED and the credit is back.
- [ ] A full 10-minute call: questions come from the plan in order, notes are saved, and the call ends by itself at the end of the plan or at the cap.
- [ ] After the call: turns are stored in order with times, the audio is in ImageKit, one credit is CHARGED, +100 XP, and the streak counts the day.
- [ ] End the call yourself at 1 minute: refunded the first time in the window, charged the second time.
- [ ] Deny the microphone: no charge, and Try again works.
- [ ] Block the end-of-call webhook (stop the tunnel): reconciliation completes the session after length + 10 minutes.
- [ ] A forged webhook (bad signature or old timestamp) gets 401. A webhook for an unknown call gets a tool error.
- [ ] Two open sessions at once: refused.
- [ ] Reduced motion: the interviewer tile shows the poster with a status label.
- [ ] Indian-English test script: the transcript gets the tech terms right.

---

## 11. Open questions

1. **Vapi account and billing:** you'll need a Vapi org and keys for build step 1. Check Vapi's current per-minute pricing for the chosen transcriber, voice and model, since it decides the free plan's cost per user (40 minutes a month).
2. **Clips:** until the [asset brief](assets/interviewer.md) is delivered, the tile shows a static clay placeholder poster.

## 12. Review fixes (2026-12-05)

- **Unauthorised calls are hung up.** A webhook for a call with no valid session (forged, reused or expired call token) ends the call through Vapi's live-control URL. The assistants set `monitorPlan: { listenEnabled: false, controlEnabled: true }`. The browser's Vapi key now lasts 2 minutes (`START_KEY_MINUTES`); the call token still binds for 10.
- **Silent calls go back to the lobby.** An end report where the candidate never spoke resets the session to READY on the same credit (tool results and notes cleared), up to `MAX_CONNECT_ATTEMPTS` (3) per session, counted in `InterviewSession.connectAttempts`. After that, or if it reaches the finish job anyway, a silent call is FAILED and refunded (`NO_ANSWER`), never charged.
- **End reports bind with an expired token.** The token is single-use, so an end report may bind a READY, unbound session after the 10 minutes.
- **Hard deadlines.** `interview-recover` fails and refunds IN_PROGRESS sessions past their length plus 60 minutes (after one last provider lookup) and PROCESSING sessions older than 24 hours (`CALL_LOST`), so a stuck call can't block new interviews.
- **Reconcile per call.** `interview/started` carries `callId`; the reconcile job is keyed on it and ignores a call that is no longer the session's.
- **Config.** The assistant namespace no longer falls back to `NODE_ENV` (`VAPI_ASSISTANT_ENV`, else `VERCEL_ENV`, else `development`). The browser key allows the Vercel deployment URLs as origins. The open-interview partial index is declared in `schema.prisma`.
- **Spike-tolerant parsing.** Webhook timestamps are accepted in seconds or milliseconds; recordings download from the report's Vapi URL first, then the mono-recording endpoint.
