# HireMentis — Implementation Plan

A job-preparation platform. Users share what they already know (a resume, their education and work, their goal), and HireMentis builds a roadmap made for that one person. The roadmap contains learning modules, graded tasks, real-time AI mock interviews and detailed feedback, and it adapts as the user progresses.

This document covers **what needs to be built** and **how it fits together**. There are no dates or team assumptions. Phases are ordered by dependency, not by schedule.

> **Change of direction (Dec 2026).** The first plan was built around a curated taxonomy: seeded domains, roles with fixed skill maps, and target levels shared by everyone who picked the same role. That has been dropped. Two people aiming for "Software Engineer" can be in completely different places, so **no role templates and no seed data**. Each roadmap is planned by AI from that user's own information. The one shared thing is a **module library** of teaching content (lessons, quizzes, flashcards). It grows on demand and is reused so tokens aren't spent writing "What is a Promise?" for every user. Free usage is limited by **monthly credits**.

---

## 1. Principles

1. **Personal by default.** Nothing is assigned from a template. A roadmap comes from the user's profile, resume, goal, time and progress, and every item in it says why it's there for *this* user.
2. **Shared teaching, personal plan.** Reusable teaching content (lessons, quizzes, flashcards) sits in a shared **module library**. The plan built from it is personal: which modules, in what order, which sub-topics to skip, what to emphasise. So is anything that depends on the person, such as projects, written practice and interviews.
3. **The library grows from use, never from a seed.** When a roadmap needs a module that doesn't exist, it is created at that moment, checked against existing modules (by embedding similarity) to avoid duplicates, and kept for later users. Its content is written the first time someone opens it.
4. **Credits gate the expensive work.** On the free plan, roadmap creation and mock interviews use credits that reset on a rolling 30 days. Paid plans come after the MVP.
5. **Provider-agnostic interviews.** Vapi powers the MVP interviewer. Everything after the call (transcript, feedback, scoring) works on our own normalized format, so the provider can be replaced.
6. **Every AI call is typed and metered.** Outputs are structured and validated by Zod. Tokens and cost are logged per user and per feature. A failed generation never costs the user a credit.

---

## 2. Tech Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components), TypeScript, React Server Components + Server Actions |
| UI | Tailwind CSS v4 with the Sage Clay design system (`docs/DESIGN.md`), Hugeicons |
| Forms & validation | Zod (shared schemas client/server) |
| Database | PostgreSQL + **pgvector** (enabled in the initial migration) |
| ORM | Prisma (`prisma-client` generator, output `src/generated/prisma`) |
| Auth | Better Auth: email/password with **email OTP verification**, Google OAuth, password reset via OTP |
| Email | Resend + React Email templates |
| Text AI | OpenAI (official `openai` SDK): structured outputs + embeddings; model set per feature |
| Voice interviews | **Vapi** (web SDK + server webhooks) behind an `InterviewProvider` abstraction |
| Background jobs | Inngest (resume parsing, roadmap planning, content writing, feedback reports, streaks, emails) |
| File storage | **ImageKit**: resumes, recordings, avatars. Signed client uploads, private files via signed URLs |
| Observability | Sentry (errors), PostHog (product analytics), `AiUsage` table (AI cost) |
| Hosting | Vercel |
| Tooling | pnpm, ESLint, Vitest (unit), Playwright (e2e), GitHub Actions CI |

---

## 3. System Architecture

```
                          ┌───────────────────────────────────────────┐
                          │               Next.js app                 │
 Browser ───────────────► │  UI (RSC) · Server Actions · Route APIs   │
  │  Vapi Web SDK         │                                           │
  │  ImageKit upload      │  modules/                                 │
  │  MediaRecorder (cam)  │   auth · onboarding · profile · resume    │
  │                       │   goals · credits · library · roadmap     │
  │                       │   learning · gamification · interviews    │
  │                       │   feedback · jd                           │
  │                       └───┬───────────┬──────────┬───────────┬────┘
  │                           │           │          │           │
  │                      PostgreSQL    OpenAI     Inngest    ImageKit /
  │                      + pgvector                (jobs)      Resend
  │                                                    ▲
  └──── WebRTC voice ────► Vapi ── webhooks/tools ─────┘ (via /api/webhooks/vapi)
```

One Next.js application, organized by feature module. No microservices. The interview "service" is Vapi plus our webhook handlers.

### How a roadmap is made

```
profile + resume + goal (+ JD) + time available
        │
        ▼
 roadmap.assess ──► personal skill snapshot (strengths, gaps, evidence — user's own words)
        │
        ▼
 library search (pgvector) ──► candidate modules for each gap
        │
        ▼
 roadmap.plan ──► picks modules by id, orders them into phases, skips what they know,
        │         writes "why this is here", proposes NEW modules where nothing fits
        ▼
 new modules: dedupe by embedding → create outline in library
        │
        ▼
 Roadmap ACTIVE (credit charged)  ──► tasks are created when the user opens a module:
                                       shared units (lessons/quizzes/flashcards, written once)
                                       + personal tasks (projects, written practice)
```

---

## 4. Project Structure

```
hirementis/
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ src/
│  ├─ app/
│  │  ├─ (marketing pages)      # landing; pricing after MVP
│  │  ├─ sign-in, sign-up, …    # auth pages
│  │  ├─ onboarding/            # about → resume → review → done
│  │  ├─ dashboard/
│  │  ├─ roadmap/               # create roadmap, roadmap view, roadmap/[itemId] (module + tasks)
│  │  ├─ interviews/            # list, lobby, room/[id], report/[id]
│  │  ├─ goals/                 # goals list, paste a JD (Phase 9)
│  │  └─ api/
│  │     ├─ auth/[...all]/      # Better Auth handler
│  │     ├─ inngest/            # Inngest endpoint
│  │     ├─ webhooks/vapi/      # Vapi server URL (events + tool calls)
│  │     └─ uploads/auth/       # ImageKit upload auth
│  ├─ modules/                  # domain logic, one folder per feature
│  │  └─ <module>/ actions.ts · service.ts · queries.ts · schemas.ts
│  ├─ components/
│  ├─ lib/
│  │  ├─ ai/                    # OpenAI wrapper, prompts/, schemas/, embed, usage metering
│  │  ├─ interview-provider/    # InterviewProvider interface + vapi adapter
│  │  └─ db, storage (ImageKit), email
│  ├─ inngest/                  # client + functions
│  └─ emails/
└─ docs/
```

There is no `prisma/seed/` for learning content. Badge definitions live in code and are upserted on deploy (they're product rules, not learning content).

---

## 5. Feature Modules — What to Build

### 5.1 Authentication (Better Auth) — built
- Email + password sign-up → 6-digit OTP via Resend → verify. Unverified users can't reach the app.
- Google OAuth, linked when the verified email matches.
- Forgot password via OTP. Rate limits on OTP and sign-in.
- **Still to do (Phase 10):** change password, sign out of all sessions.

### 5.2 Onboarding & Profile — built
- Wizard (resumable, `onboardingStep`): **About you** (target role picked from the search box or typed, current status, location) → **Resume** (upload, or fill in by hand) → **Review** (experience, education, projects, certificates, skills, all editable).
- Profile summary on the dashboard. Every step can be reopened to edit.
- The target role is the user's own text (`Profile.targetRoleText`). The popular-roles list in the search box is only a typing aid. It is never mapped to a template.

### 5.3 Resume Parsing (AI) — built
- Upload → ImageKit (private) → Inngest → text extraction → OpenAI structured output → draft for review.
- Skills stay in the user's own words (`Profile.skillNames`). There is no shared skill catalogue to match them against.

### 5.4 Goals & Credits
**Goals**
- A goal is what the user is preparing for, in their words: a role ("Backend engineer at a fintech"), or a pasted job description (Phase 9).
- Created from the **Create my roadmap** screen after onboarding. It's prefilled from `targetRoleText` and also asks:
  - target date (optional);
  - hours per week they can give;
  - anything else, such as a company they're aiming for, constraints, or what they already feel weak at.
- **Quick check:** 4–6 short questions written for this user (`roadmap.questions`), such as "How comfortable are you with SQL?" or "Have you built an API?". They come as quick choices, not a test. The answers go into planning with the rest of the user's information. This is what keeps roadmaps for thin profiles (a student with a one-line resume) from coming out generic. It runs before any credit is used and is rate-limited.
- A user can have several goals and one active roadmap per goal. One goal is active at a time.

**Credits**
- Plan limits live in config, not the database: `free = { roadmaps: 1, interviews: 2, periodDays: 30 }`.
- **Rolling 30-day window from sign-up. Unused credits don't carry over.** The current window is `createdAt + 30·n` days.
- **A roadmap credit** is used when:
  - a roadmap is created for a goal (a role or a JD);
  - an existing roadmap is **rebuilt**, for example after a big profile change such as a new job. A rebuild keeps completed items and re-plans the rest.
- These are free:
  - automatic adaptation (extra tasks after weak scores, inserting a missing module, reordering);
  - finishing modules;
  - editing the profile.
- **An interview credit** is used by every mock interview, wherever it starts: after a module, from the interviews page, or for a JD.
  - It is charged once the call has been **connected for 2 minutes**.
  - A shorter call the user ends themselves is refunded once per window. After that, it counts.
  - A call that fails on our side or the provider's is always refunded.
- **Lifecycle: reserve → charge → refund.**
  - When a generation is requested, the credit is *reserved* in the same transaction that checks the balance, so two tabs can't both use the last credit.
  - It is *charged* when the roadmap becomes active, or once the interview call has been connected for 2 minutes.
  - It is *refunded* if generation fails or the call drops due to our side or the provider.
- The UI always shows what's left and when it resets ("1 roadmap · 2 interviews left · resets 14 Jan"). When credits run out, it explains when they come back. A paid upgrade prompt is added after the MVP.

### 5.5 Module Library (shared, grown on demand)
- **A tree of modules.** A module can have child modules, for example *JavaScript → Async JavaScript → Promises & async/await*. Units (lessons, quizzes, flashcards) usually sit on the leaf modules.
- **A module is created** when a roadmap plan proposes it because no existing module fits. The record holds:
  - title, summary and level (foundation / core / advanced);
  - tags and a parent;
  - an **outline**: the topics and outcomes the module covers, plus the planned units;
  - an embedding of the title, summary and outline.
- **Size and placement rules** keep the tree tidy as different roadmaps add to it:
  - A leaf module is roughly 2–6 hours of work. Bigger topics are split into child modules.
  - A new module must sit under an existing parent when one fits. The planner sees the parent candidates and has to justify creating a new top-level module.
  - Titles are plain topic names, such as "Asynchronous JavaScript", never "JS async stuff for beginners".
- **Duplicate check before creating.** Find the nearest modules by vector similarity (cosine):
  - **≥ 0.90:** reuse the existing module. The planner tells the user how it applies to them.
  - **0.80–0.90:** a cheap AI check decides ("is X the same as Y?").
  - **Below 0.80:** create a new module.

  Every decision is logged so the thresholds can be tuned on real data.
- **Accuracy:**
  - Every lesson links to official documentation or other primary sources.
  - Quiz answers get a second AI check (`library.verify`) before a unit is saved as `READY`.
  - Every unit has a **Report a problem** button from the first release. Flags are stored for review.
- **Unit content is written lazily.** The first time any user opens a module, each unit is written and stored as `READY`. The write is idempotent: one Inngest run per module (concurrency key), and the database moves units from `OUTLINE` to `READY` with a conditional update. Every later user reads the stored content.
- **Shared content is never personal.** It holds no names, no resume details and nothing about "you". Anything personal goes into the roadmap item or a personal task.
- Content records which prompt version wrote it, so it can be rewritten later without breaking user progress.
- Admin review of flags, editing, and merging duplicates come after the MVP. Collecting flags doesn't wait for that.

### 5.6 Personal Roadmap Planning
Runs as an Inngest job and uses one roadmap credit.
1. **Assess (`roadmap.assess`).** Reads the profile, experiences, projects, education, skills (free text), the goal, the hours and target date, and the quick-check answers. Produces a **skill snapshot**:
   - strengths, each with evidence from their own profile;
   - gaps, each with how big it is and why it matters for their goal;
   - an estimated level per skill (0–5) with confidence.

   The snapshot is stored on the roadmap and upserted into the user's own `UserSkill` rows.
2. **Find candidates.** Each gap is embedded and searched against the library (pgvector `<=>`), giving a short list of candidate modules with their child trees.
3. **Plan (`roadmap.plan`).** Gets the snapshot, the goal, the time available, the candidates, and what the user has already **completed in earlier roadmaps**. Returns:
   - phases, such as *Fill the gaps → Go deeper → Interview-ready*, each with modules chosen **by id from the candidates** (or their children). Every item is a leaf module, because an item's tasks come from its own module's units;
   - for each item:
     - `why`, tied to the user's own background;
     - `focus`: units to skip because they already know them, and topics to emphasise;
     - estimated hours;
     - dependencies on other items;
   - **new modules** to create where nothing fits: title, summary, parent, level and outline.

   Ids are validated against the candidate list, and invented ids are rejected and retried.
4. **Materialise.** Create the new library modules (with the duplicate check), save `Roadmap` and `RoadmapItem` rows, set the first available items, and charge the credit.
   - **Head start:** right away, write the shared units and personal tasks for the first 2–3 items in the background, so opening the roadmap feels instant.
   - **Rebuild:** if the goal already has a roadmap, the user can rebuild it for a roadmap credit. The old roadmap is archived, its completed items carry over as done, and only unfinished work is re-planned using the current profile.
5. **Fit to time.** The estimated hours are compared with hours per week × time to the target date. If it doesn't fit, the plan marks lower-priority items optional and the UI says so honestly.

### 5.7 Learning & Tasks
- **Opening a roadmap item creates its tasks:**
  - **shared tasks** pointing at library units (lessons, quizzes, flashcards), leaving out the units the plan skipped for this user;
  - **personal tasks** written for this user (`task.personal`): a `PROJECT` that builds on their real stack or past projects, `WRITTEN` answers in the context of their goal, and `PRACTICE` exercises.
- Task types:
  - `LESSON`: explanation plus external resources.
  - `QUIZ`: auto-graded.
  - `FLASHCARDS`.
  - `WRITTEN`: AI-graded short answer. Code snippets are reviewed, not run.
  - `PROJECT`: checklist plus AI review.
  - `PRACTICE`: personal exercise.

  Code execution is after the MVP.
- **Progress.** Items unlock by their dependencies. Finishing every required task completes the item. When an item completes, `UserSkill` is updated with evidence, a **topic mock interview is suggested** (it uses an interview credit), and XP is awarded.
- **Rate limits.** Personal task writing and AI grading aren't paid for with credits, so they have per-user daily limits (in config). The user sees a clear "come back tomorrow" message, never a silent failure.
- **Adaptation is free.** Low quiz or written scores, or weak interview feedback, add personal follow-up tasks or insert a library module into the current roadmap (`roadmap.adapt`). The user sees what was added and why.

### 5.8 Gamification
The MVP has **XP, levels and streaks**. Badges come after the MVP.
- **XP** for tasks (by type × difficulty), first-try bonuses, interview completion and streak milestones. Stored as an append-only `XpEvent` ledger. `UserStats` holds the derived totals.
- **Levels** from cumulative XP (curve in config).
- **Daily streaks** in the user's timezone, with streak freezes earned through XP. An hourly Inngest cron evaluates streaks and sends streak-at-risk emails.
- **Badges (after the MVP).** Rules defined in code (first interview, 7-day streak, first module mastered, interview score ≥ 8, …).
- Progress rings, a daily goal widget and finishing moments, within the Sage Clay motion rules. Leaderboards come after the MVP.

### 5.9 AI Mock Interviews (Vapi)
See section 7 for the integration design.
- **Interview types:** technical topic (discussion-based), behavioral, system design (verbal), HR, mixed, and JD/company-specific. Live coding comes after the MVP.
- **Personal plans.** `interview.plan` uses the user's profile, skill snapshot, roadmap progress and goal (or JD). Questions are not drawn from a shared bank.
- **Entry points:**
  - suggested after a roadmap item;
  - the interviews page (choose type and focus);
  - a JD goal.

  Every one shows the credit cost before the user starts.
- **Lobby:** camera and mic check, recording consent, details (duration, type, difficulty), credits left.
- **Room:**
  - interviewer tile with an avatar driven by Vapi speech and volume events;
  - candidate camera;
  - live captions, timer, question progress;
  - end button.
- Reconnect handling and a graceful end. Free-plan interviews are capped at **20 minutes**, with the limit in plan config. Vapi minutes are the biggest cost per user.

### 5.10 Interview Feedback Reports
- Generated in Inngest after the call, from the normalized transcript, interviewer notes, and the plan's rubric.
- **The report contains:**
  - overall score and verdict (Strong / Lean hire / Not yet);
  - per question: what was asked, a summary of the answer, the rubric score, what was missing, a model answer, and a timestamp into the recording;
  - per-skill scores, which update `UserSkill` (by name, in the user's own skill list) with evidence;
  - delivery: words per minute, filler words, long pauses, answer length, all from transcript timings;
  - strengths, areas to improve, and **recommended follow-up tasks**, added to the active roadmap for free.
- A report page with recording playback synced to the transcript.
- Compare with earlier attempts. A retake uses an interview credit.

### 5.11 Job-Description Goals
- Paste the JD text (or upload a PDF; URL import comes after the MVP).
- `jd.parse` extracts company, title, seniority, responsibilities, required and preferred skills with importance, and interview hints. These are stored on the `JobDescription`.
- Creating a roadmap for a JD goal uses a roadmap credit. The planner receives the parsed JD as the goal, and the user's completed library modules count as done, so earlier work carries over.
- A JD-specific mock interview (interview credit).
- A **readiness score** per JD, updated as tasks and interviews are completed.

### 5.12 Dashboard
- **Already built:** the profile summary.
- **To add:**
  - active goal and readiness;
  - the current roadmap phase and next items;
  - today's tasks;
  - streak, XP and level;
  - credits left and the reset date;
  - the suggested interview;
  - recent feedback.
- The locked "Your path" stone turns into "Create my roadmap" once onboarding is done.

### 5.13 Platform Concerns (MVP)
- Credits enforced in the server actions that start generation (section 5.4), plus per-feature rate limits.
- `AiUsage` logged for every call, so cost per user and per feature is visible in the database before an admin UI exists.
- Privacy: account deletion cascades to DB rows, ImageKit files and provider recordings.
- Notifications: email only (report ready, streak at risk).

---

## 6. AI Layer (OpenAI)

All calls go through `lib/ai`:

```ts
runStructured({ feature, model, system, input, schema, userId }) // → typed result, logs AiUsage
embed(texts[])                                                     // → vectors for pgvector
```

| Feature key | Input | Output schema | Runs in | Shared or personal |
|---|---|---|---|---|
| `resume.parse` | Resume text | `ParsedResume` | Inngest | Personal |
| `roadmap.questions` | Profile, goal | `QuickCheck` (4–6 questions with choices) | Request | Personal |
| `roadmap.assess` | Profile, goal, time, quick-check answers | `SkillSnapshot` (strengths, gaps, levels, evidence) | Inngest | Personal |
| `roadmap.plan` | Snapshot, goal, candidates, completed modules | `RoadmapPlan` (phases, items by module id, why, focus, new modules) | Inngest | Personal |
| `library.dedupe` | Proposed module, near matches | `{ sameAs: id \| null }` | Inngest | — |
| `library.unit` | Module outline, unit spec | `UnitContent` (lesson / quiz / flashcards, with source links) | Inngest, once per unit | **Shared** |
| `library.verify` | Quiz unit | `{ ok, problems[] }` | Inngest, before `READY` | **Shared** |
| `task.personal` | Roadmap item, profile, snapshot | `PersonalTask[]` (project / written / practice) | Inngest on item open | Personal |
| `task.grade` | Task, submission | `TaskGrade` | Request | Personal |
| `roadmap.adapt` | Item, scores, feedback | `Adaptation` (tasks to add, module to insert) | Inngest | Personal |
| `jd.parse` | JD text | `ParsedJobDescription` | Inngest | Personal |
| `interview.plan` | Type, profile, snapshot, progress, goal/JD | `InterviewPlan` (sections, questions, rubrics, follow-ups, time budget) | Inngest | Personal |
| `interview.feedback` | Plan, transcript, notes | `FeedbackReport` | Inngest | Personal |

- Prompts live in `lib/ai/prompts/` as versioned functions. The prompt version is stored with every output.
- Embeddings are only for library modules (`vector(1536)`), with similarity through `$queryRaw` and `<=>`.
- The model is set per feature in config.
- User-provided text (resume, JD, goal notes) is treated as data inside prompts, and outputs are schema-validated.

---

## 7. Interview Integration (Vapi) — Detailed Design

### 7.1 Provider abstraction
```ts
interface InterviewProvider {
  buildClientStartConfig(session): ClientStartConfig      // what the browser needs to start the call
  handleWebhook(req): ProviderEvent                        // verify + parse provider events
  normalizeTranscript(raw): NormalizedTurn[]               // our format
  fetchRecording(callId): RecordingRef
}
```
Everything after the call (feedback, skills, XP) uses only `NormalizedTurn[]` and our own records, so Vapi can be replaced without touching downstream code.

### 7.2 Assistants
- One **base Vapi assistant per interview type**, defined in the repo (`lib/interview-provider/vapi/assistants/`) and pushed to Vapi with a sync script, so the prompts stay under version control.
- Configured with the OpenAI model, transcriber, voice, maximum duration, end-call phrases, our webhook as server URL, and tools.
- Per-session data goes in as variable values and overrides, plus metadata `{ sessionId }`, from our server. It is never trusted from the client.

### 7.3 Interviewer tools (function calls to our webhook)
| Tool | Purpose |
|---|---|
| `get_next_question` | The next question from the user's pre-generated plan, with follow-up guidance and time remaining. |
| `record_answer_note` | The interviewer notes an assessment and which rubric points were covered. |
| `end_interview` | Marks the session done when the plan is finished or time is up. |

### 7.4 Call lifecycle
1. **Create:** the user picks an interview → an interview credit is **reserved** → Inngest writes the personal `InterviewPlan` → `InterviewSession(status: READY)`.
2. **Start:** lobby → `POST /interviews/:id/start` checks the reservation and status → returns the client start config → the browser starts the call with the Vapi Web SDK → status `IN_PROGRESS`. Once the call has been connected for 2 minutes, the credit is **charged**. A shorter call the user ends is refunded once per window.
3. **During the call:**
   - SDK events drive the UI: speech start/end and volume animate the avatar, and transcript messages become captions.
   - The candidate's camera and mic are recorded with `MediaRecorder` and uploaded to ImageKit (private) after the call, using server-issued upload auth. Recordings are kept compressed and split into segments if needed.
   - Tool calls hit `/api/webhooks/vapi`, are verified with the Vapi server secret, and are routed to handlers.
4. **End:** the end-of-call webhook stores the raw payload, normalized turns, call cost and recording (copied to ImageKit) → status `PROCESSING` → Inngest event `interview/completed`.
5. **Post-processing (Inngest):** delivery metrics → feedback report → `UserSkill` updates → follow-up tasks on the roadmap → XP and badges → "your report is ready" email → `COMPLETED`.
6. **Failure paths:**
   - A call that never connects, or drops early on our side or the provider's, is **refunded**.
   - If the webhook never arrives, a delayed job fetches the call from the Vapi API.
   - If report generation fails, it retries, then ends `FAILED` with a visible message and a refund.

> Confirm exact Vapi field and event names against the current Vapi docs during Phase 7.

### 7.5 "Video call" experience on a voice provider
Vapi handles voice. The video-call feel comes from our UI: the avatar tile animated by speech and volume, the candidate's camera, captions and a timer. A real video avatar can be added later behind the same room UI.

---

## 8. Data Model

Built and migrated: Better Auth tables, `User`, `Profile`, `Experience`, `Education`, `Project`, `Certification`, `ResumeUpload`, `AiUsage`. The Phase 3 migration (`20261204120000_personal_roadmaps_and_credits`) applied all of 8.1–8.3 at once, because the reshaped tables reference each other and none held data. `prisma/schema.prisma` is the source of truth; the draft below is kept for the reasoning.

### 8.1 Removed (taxonomy approach)
The initial migration created these, but no code uses them. A migration in Phase 3 drops them:
- `Domain`, `Role`, `Skill`, `SkillPrerequisite`, `RoleSkill`: no curated or generated role templates.
- `JobDescriptionSkill`: JD skills stay inside `JobDescription.parsed`.
- `Assessment`: the diagnostic quiz moves to after the MVP.
- `InterviewQuestionBank`: keyed by `Skill`; interview plans are written per user (`interview.plan`).
- `TaskContent`: replaced by `LibraryUnit`, which is keyed by module, not by a global skill.
- `LearningPath`, `PathModule`: replaced by `Roadmap` and `RoadmapItem`.
- Enums `ContentSource`, `ReviewStatus`, `PathStatus`, `ModuleStatus`.

### 8.2 Changed
- `User`: add `plan Plan @default(FREE)` and `creditUses CreditUse[]`. Replace `learningPaths` with `roadmaps` and remove `assessments`.
- `UserSkill`: per user, free text. `name` (as written) and `key` (lower-cased, used for upserts) replace `skillId`. The unique index is `[userId, key]`. `SkillEvidence` stays.
- `Goal`: `targetRole String` (the user's words) replaces `roleId`. Add `targetDate`, `hoursPerWeek` and `notes`.
- `Task`: belongs to a `RoadmapItem`. It either points at a shared `LibraryUnit` or holds personal `content`.
- `InterviewSession`: `roadmapItemId` replaces `moduleId`.
- Credits link one way: `CreditUse.refId` holds the roadmap or interview session id (unique per kind). Neither `Roadmap` nor `InterviewSession` stores a `creditUseId`.
- `Roadmap.rebuiltFromId` points a rebuild at the roadmap it replaced.
- `FeedbackItem`: `skillName String` replaces `skillId`.
- `Resume`: `goalId` replaces `targetRoleId` and `targetJobDescId` (the resume builder comes after the MVP).

### 8.3 New and changed models (draft)
```prisma
enum Plan          { FREE }                        // paid plans added after the MVP
enum GoalType      { ROLE JOB_DESCRIPTION }
enum RoadmapStatus { PLANNING ACTIVE COMPLETED ARCHIVED FAILED }
enum ItemStatus    { LOCKED AVAILABLE IN_PROGRESS COMPLETED SKIPPED }
enum ModuleLevel   { FOUNDATION CORE ADVANCED }
enum ContentStatus { OUTLINE READY RETIRED }
enum UnitType      { LESSON QUIZ FLASHCARDS }
enum TaskType      { LESSON QUIZ FLASHCARDS WRITTEN PROJECT PRACTICE }
enum TaskStatus    { TODO IN_PROGRESS COMPLETED SKIPPED }
enum SkillSource   { RESUME SELF ROADMAP TASK INTERVIEW }
enum CreditKind    { ROADMAP INTERVIEW }
enum CreditStatus  { RESERVED CHARGED REFUNDED }   // CHARGED → REFUNDED only for failures on our side
enum RefundReason  { FAILED ENDED_EARLY STALE }    // ENDED_EARLY counts toward the once-per-window refund

// ---------- Goals ----------
model Goal {
  id               String    @id @default(cuid())
  userId           String
  type             GoalType
  targetRole       String               // the user's own words, never mapped to a template
  jobDescriptionId String?
  targetDate       DateTime?
  hoursPerWeek     Int?
  notes            String?              // company, constraints, what they feel weak at
  isActive         Boolean   @default(true)
  readiness        Float     @default(0)
  createdAt        DateTime  @default(now())
  roadmaps         Roadmap[]
}

// ---------- User skills (personal, free text) ----------
model UserSkill {
  id         String          @id @default(cuid())
  userId     String
  name       String                     // as the user / AI wrote it
  key        String                     // lower-cased name for upserts
  level      Float                      // 0-5
  confidence Float                      // 0-1
  updatedAt  DateTime        @updatedAt
  evidence   SkillEvidence[]
  @@unique([userId, key])
}

// ---------- Module library (shared, grown on demand) ----------
model LibraryModule {
  id         String          @id @default(cuid())
  slug       String          @unique
  title      String
  summary    String
  level      ModuleLevel
  tags       String[]
  parentId   String?
  parent     LibraryModule?  @relation("tree", fields: [parentId], references: [id])
  children   LibraryModule[] @relation("tree")
  order      Int             @default(0)    // among siblings
  outline    Json                           // topics, outcomes, planned units
  status     ContentStatus   @default(OUTLINE)
  promptVer  String
  embedding  Unsupported("vector(1536)")?
  usageCount Int             @default(0)
  createdAt  DateTime        @default(now())
  units      LibraryUnit[]
  @@index([parentId])
}

model LibraryUnit {
  id        String        @id @default(cuid())
  moduleId  String
  type      UnitType
  order     Int
  title     String
  content   Json?                            // null until first opened
  status    ContentStatus @default(OUTLINE)
  promptVer String?
  createdAt DateTime      @default(now())
  @@unique([moduleId, order])
}

// ---------- Personal roadmap ----------
model Roadmap {
  id          String        @id @default(cuid())
  userId      String
  goalId      String
  title       String
  summary     String?
  status      RoadmapStatus @default(PLANNING)
  assessment  Json?                          // SkillSnapshot at planning time
  progress    Float         @default(0)
  promptVer   String
  createdAt   DateTime      @default(now())
  completedAt DateTime?
  items       RoadmapItem[]
}

model RoadmapItem {
  id              String     @id @default(cuid())
  roadmapId       String
  libraryModuleId String
  phase           Int
  order           Int
  why             String                     // tied to this user's background
  focus           Json?                      // skipped child modules/units, emphasis
  estHours        Float?
  dependsOn       String[]                   // other item ids
  optional        Boolean    @default(false)
  status          ItemStatus @default(LOCKED)
  addedBy         String     @default("plan") // plan | adapt
  startedAt       DateTime?
  completedAt     DateTime?
  tasks           Task[]
  @@unique([roadmapId, order])
}

model Task {
  id            String     @id @default(cuid())
  roadmapItemId String
  order         Int
  type          TaskType
  libraryUnitId String?                      // shared lesson / quiz / flashcards
  content       Json?                        // personal task written for this user
  reason        String?                      // for adapt-added tasks: why it was added
  xp            Int
  required      Boolean    @default(true)
  status        TaskStatus @default(TODO)
  attempts      TaskAttempt[]
}

// ---------- Credits ----------
model CreditUse {
  id          String       @id @default(cuid())
  userId      String
  kind        CreditKind
  status      CreditStatus @default(RESERVED)
  refId       String                         // roadmap or interview session id
  periodStart DateTime                       // start of the rolling window it counts in
  createdAt   DateTime     @default(now())
  settledAt   DateTime?
  @@unique([kind, refId])
  @@index([userId, kind, periodStart])
}
```

`TaskAttempt`, `UserStats`, `XpEvent`, `Badge`, `UserBadge`, `JobDescription` (without the skills relation), `InterviewSession`, `InterviewTurn`, `InterviewArtifact`, `FeedbackReport` and `FeedbackItem` keep their current shape apart from the changes in 8.2. Relations, `onDelete` rules and indexes are finalized in the phase that builds each model.

---

## 9. Background Jobs (Inngest)

| Event / schedule | Function |
|---|---|
| `resume/uploaded` | Extract text → parse → save draft (built) |
| `roadmap/requested` | Assess → search the library → plan → create new modules (with duplicate check) → save roadmap → charge or refund the credit → head start on the first 2–3 items |
| `roadmap-item/opened` | Write missing shared units for the module (once, concurrency keyed by module; quizzes verified) → write personal tasks |
| `task/graded` (low score) | `roadmap.adapt` → add follow-up tasks or insert a module |
| `roadmap-item/completed` | Unlock dependents → update `UserSkill` → award XP → suggest an interview |
| `jd/submitted` | Parse the JD → ready to create a roadmap |
| `interview/requested` | Write the personal interview plan → session `READY` |
| `interview/completed` | Copy recordings → delivery metrics → feedback → skill updates → follow-up tasks → XP and badges → email |
| `interview/reconcile` (delayed) | If no end report arrived, fetch the call from the provider, then finish or abandon (with a refund) |
| `credits/release-stale` (cron, hourly) | Refund reservations stuck longer than a timeout |
| Cron (hourly per timezone) | Streak evaluation, streak-at-risk emails |
| Cron (daily) | Clean up orphaned uploads, roll up AI usage |

---

## 10. Security & Privacy
- All AI and provider keys stay server-side. Only the Vapi public key reaches the browser.
- Webhooks verified with the Vapi server secret. Handlers are idempotent, keyed by provider call id and event.
- An ownership check on every server action. Credit checks are server-only and run inside a transaction.
- ImageKit: the private key stays server-side, uploads use short-lived signatures, and resumes and recordings are private and served through short-lived signed URLs.
- Recording consent before every interview, and a retention policy for recordings.
- Rate limits on auth, generation and interview starts.
- **Shared library content must never contain user data.** Personal context only goes into personal records, and the `library.unit` prompt receives no profile data.
- Account deletion cascades to DB rows, ImageKit files and provider recordings. The user's personal records are deleted, and shared library modules stay.
- Prompt-injection hygiene: resume, JD and goal text are treated as data, and outputs are schema-validated.

---

## 11. Build Phases (ordered by dependency)

Each phase says what "done" means. **Phases 3–9 make up the MVP.**

### Phase 0 — Foundation ✅
Next.js, TypeScript, Tailwind, Prisma + Postgres + pgvector, typed env, ImageKit upload auth, Resend, Inngest, AI wrapper with usage logging.

### Phase 1 — Authentication ✅
Email/password + OTP, Google OAuth, password reset, protected routes, email templates, rate limits.

### Phase 2 — Onboarding, Profile & Resume Parsing ✅
Wizard, resume upload + AI parsing + review, editing from the dashboard, unsaved-changes guard.

### Phase 3 — Goals & Credits (built)
Built: `src/modules/credits/` (plans, window, service, release-stale job), `src/modules/goals/`, `/roadmap/new`, the dashboard goal, credits line and Create my roadmap stone.

- Migration dropping the taxonomy tables (8.1) and adding `Goal` changes, `Plan` and `CreditUse`.
- Plan limits in config.
- Credit service: balance in the rolling window; reserve, charge and refund; the stale-reservation cron. Unit tests for windows, concurrency and refunds need a test runner, which isn't set up yet.
- **Create my roadmap** screen: the goal prefilled from the onboarding role, plus target date, hours per week and notes. Credits shown with the reset date. (The quick check joins this screen in Phase 4.)

**Done when:** a user can save a goal, sees "1 roadmap · 2 interviews left · resets …", and a test reservation is charged or refunded correctly.

### Phase 4 — Module Library & Personal Roadmap Planning (built)
Built with the Phase 5 content writers pulled forward so the head start works: `library.unit`, `library.verify` and `task.personal` (`src/modules/library/content.ts`, `src/modules/learning/`). A unit that fails its checks twice is set to `RETIRED` and skipped rather than blocking the module.

- `LibraryModule` and `LibraryUnit` with embeddings.
- Vector search and the duplicate check (thresholds and size and placement rules from 5.5).
- The quick check (`roadmap.questions`) on the Create my roadmap screen.
- `roadmap.assess`, `roadmap.plan` and the `roadmap/requested` job, including the head start on the first items.
- Rebuilding a roadmap (one credit).
- `UserSkill` from the snapshot.
- Roadmap view: phases, items with "why this is here", what was skipped and why, hours vs. time available.
- A "building your roadmap" state, and the failure state with a refund.

**Done when:** two users with the same target role but different profiles get visibly different roadmaps. Modules a user needs are reused from the library when they exist and created when they don't. One credit is used per roadmap.

### Phase 5 — Learning & Tasks (built)
- Lazy writing of shared units, and personal tasks on opening an item.
- Task UI for every MVP type, with automatic quiz grading and AI review of written, practice, and project submissions.
- Quiz verification (`library.verify`), source links on lessons, and the **Report a problem** button.
- Daily limits on personal task writing and grading.
- Progress, dependency unlocks, `UserSkill` evidence, and `roadmap.adapt`.

**Done when:** a user completes a roadmap item end to end with graded tasks. A second user opening the same module reuses its shared units with no new AI calls for them. A weak score adds a follow-up task.

### Phase 6 — Gamification & Dashboard (built)
Build plan and decisions: [PHASE_6_PLAN.md](PHASE_6_PLAN.md).

- XP ledger, levels, and streaks with reminder emails. Badges come after the MVP.
- The dashboard additions in 5.12.

**Done when:** completing tasks visibly moves XP, level and streak, and the dashboard shows today's tasks and credits.

### Phase 7 — AI Mock Interviews (Vapi)
Build plan and decisions: [PHASE_7_PLAN.md](PHASE_7_PLAN.md). Changes from below: technical and behavioral first, 10 or 20 minutes, Vapi audio only (the camera isn't recorded), and a clay-character interviewer in video loops.

- Personal interview plans.
- Provider abstraction and the Vapi adapter, plus the assistant sync script.
- Lobby (showing credits) and the room UI.
- Tools webhook, candidate recording upload, end-of-call handling, reconciliation.
- Interview credits: reserve, charge after 2 connected minutes, refund on failure. The 20-minute cap on the free plan.

**Done when:** a user completes a live voice interview started from a roadmap item. The session, transcript and recordings are stored, and exactly one credit is used.

### Phase 8 — Feedback Reports (built)
Build plan and decisions: [PHASE_8_PLAN.md](PHASE_8_PLAN.md). Changes from below: reports only for charged calls (2+ minutes), the overall score and verdict are computed in code, filler words are verbal crutches (Deepgram drops um/uh), and a failed report refunds the credit with a free Try again.

Feedback generation, delivery metrics, a report UI with synced playback, `UserSkill` updates, follow-up tasks on the roadmap, and comparison with earlier attempts.

**Done when:** a detailed report appears after every interview, and the skill snapshot and roadmap update from it.

### Phase 9 — Job-Description Goals (built)
This is built last on purpose. The core loop (roadmap → tasks → interview → feedback) can launch without it if needed.

Built: `src/modules/jobs/` (save action, `jd/submitted` parse job, coverage), a "A role / A job description" switch on Create my roadmap, the quick check waiting for the post to be read, the parsed JD fed to `roadmap.questions`, `roadmap.assess`, `roadmap.plan` and `interview.plan`, a "How you match this job" panel on the roadmap page, and job-specific interviews (`COMPANY` type, new Vapi assistants: run `pnpm vapi:sync`). Changes from below: paste only (PDF upload comes later, with URL import), readiness per JD is the JD goal's `Goal.readiness`, and skill match uses `UserSkill` levels (ready at 3 of 5), with `roadmap.assess` told to name skills as the JD does. Migration: `20261207160000_phase_9_job_descriptions`.

JD input and parsing, JD goals, roadmaps that reuse completed library modules, JD-specific interviews, and a readiness score.

**Done when:** pasting a JD produces a tailored roadmap (one credit) that skips work already done, and a JD-specific interview.

### Phase 10 — After the MVP
- **Subscriptions and payments:** paid plans with higher limits, an upgrade path when credits run out, a pricing page, and billing that follows the rolling window.
- **Resume builder:** generated from the profile, with templates, an editor, AI rewrite / tailor / ATS check, versions and PDF export. Platform achievements can be added. Build plan and decisions: [RESUME_BUILDER_PLAN.md](RESUME_BUILDER_PLAN.md). **Built 2026-12-17** (`/resumes`, `src/modules/resumes/`); check with `pnpm resume:smoke`. No per-day PDF download limit: downloads are rendered and never stored, so there was nothing to count them by.
- **Admin:** users, AI cost per user and feature, interview failures, library review (flags, edits, merging duplicates, retiring content).
- **Account settings:** change password, sign out of all sessions, data export, email preferences.
- **Badges.**
- Library quality: admin review of flags, and units rewritten when prompts improve.
- Leaderboards, in-app notifications, JD URL import.

### Future Scope
- **Live coding interview round:** shared Monaco editor, code snapshots for the interviewer (`get_code_snapshot`), code execution (`run_code`), `CODING` interview type.
- **Code execution for tasks:** a `CODING` task type with tests run by a sandboxed engine (e.g., Judge0 / Piston).
- **System design whiteboard** shared with the interviewer.
- An in-house real-time interview stack (replacing Vapi), a real video avatar, camera-based delivery analysis, peer mock interviews, a mobile app.

---

## 12. Decisions

- **Credits:** 1 roadmap and 2 interviews per rolling 30 days. No carry-over.
- **Roadmap credit:** creating a roadmap for a goal **and** rebuilding one both use a credit. Automatic adaptation is free.
- **Interview credit:** charged once the call has been connected for 2 minutes. A shorter call the user ends is refunded once per window. Failures are always refunded. Free interviews are capped at 20 minutes.
- **Library duplicates:** cosine similarity ≥ 0.90 reuses the existing module, 0.80–0.90 goes to an AI check, and below that a new module is created. Every decision is logged for tuning.
- **Content quality:** source links on lessons, a second check on quiz answers, and a "Report a problem" button from the first release. Review tooling comes after the MVP.
- **Personalization:** a 4–6 question quick check before planning is part of the MVP.
- **MVP scope:** roadmap and tasks, mock interviews and feedback, gamification (XP, levels, streaks), and JD goals (built last).
