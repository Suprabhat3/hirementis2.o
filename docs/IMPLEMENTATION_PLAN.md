# HireMentis — Implementation Plan

A job-preparation platform. Users share what they already know, we build their resume and skill profile, they pick a target role (or paste a job description), and we give them a gamified learning path with real-time AI mock interviews and detailed feedback.

This document captures **what needs to be built** and **how it fits together**. There are no dates or team assumptions; phases are ordered by dependency, not by schedule.

---

## 1. Principles

1. **Skill graph at the core.** Everything is "user skill profile vs. target requirements → gap → path → tasks → interview → feedback → updated profile". Roles and job descriptions are both just *targets* made of skills with target levels.
2. **Open domains.** We ship curated domains/roles, but users can request any role. Unknown roles/skills are AI-generated, de-duplicated against existing ones via embeddings, stored, and reused.
3. **Generate once, reuse many times.** AI-generated task content, role skill maps and interview question banks are cached and shared across users.
4. **Provider-agnostic interviews.** Vapi powers the MVP interviewer, but everything downstream (transcript, feedback, scoring) works on our own normalized format so the provider can be replaced by an in-house stack later.
5. **Every AI call is typed and metered.** Structured outputs validated by Zod; tokens/cost logged per user and feature.

---

## 2. Final Tech Stack

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript, React Server Components + Server Actions |
| UI | Tailwind CSS, shadcn/ui, Framer Motion (gamification), Recharts (progress/skill charts) |
| Forms & validation | React Hook Form + Zod (shared schemas client/server) |
| Database | PostgreSQL (Neon or Supabase) + **pgvector** extension |
| ORM | Prisma |
| Auth | Better Auth — email/password with **email OTP verification**, Google OAuth, password reset via OTP |
| Email | Resend + React Email templates |
| Text AI | OpenAI (official `openai` SDK) — structured outputs + embeddings; model configurable per feature |
| Voice interviews | **Vapi** (web SDK + server webhooks) behind an `InterviewProvider` abstraction |
| Background jobs | Inngest (plan generation, resume parsing, feedback reports, emails, streak jobs) |
| File storage | **ImageKit** — resumes, generated PDFs, interview recordings, avatars; client-side uploads authenticated by server-issued signatures, private files served via signed URLs |
| Resume PDF | @react-pdf/renderer with ATS-friendly templates |
| Env/config | `@t3-oss/env-nextjs` (typed env validation) |
| Observability | Sentry (errors), PostHog (product analytics), `AiUsage` table (AI cost) |
| Hosting | Vercel |
| Tooling | pnpm, ESLint, Prettier, Vitest (unit), Playwright (e2e), GitHub Actions CI |

---

## 3. System Architecture

```
                          ┌───────────────────────────────────────────┐
                          │               Next.js app                 │
 Browser ───────────────► │  UI (RSC) · Server Actions · Route APIs   │
  │  Vapi Web SDK         │                                           │
  │  ImageKit upload      │  modules/                                 │
  │  MediaRecorder (cam)  │   auth · profile · resume · taxonomy      │
  │                       │   assessment · goals · paths · tasks      │
  │                       │   gamification · interviews · feedback    │
  │                       │   jd · ai · storage · email · admin       │
  │                       └───┬───────────┬──────────┬───────────┬────┘
  │                           │           │          │           │
  │                      PostgreSQL    OpenAI     Inngest    ImageKit /
  │                      + pgvector                (jobs)      Resend
  │                                                    ▲
  └──── WebRTC voice ────► Vapi ── webhooks/tools ─────┘ (via /api/webhooks/vapi)
```

Single Next.js application, organized by feature module. No separate microservices for now; the interview "service" is Vapi plus our webhook handlers.

---

## 4. Project Structure

```
hirementis/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed/                     # curated domains, roles, skills, badges
├─ src/
│  ├─ app/
│  │  ├─ (marketing)/           # landing, pricing, about
│  │  ├─ (auth)/                # sign-in, sign-up, verify-email, forgot-password
│  │  ├─ (app)/                 # authenticated area
│  │  │  ├─ onboarding/
│  │  │  ├─ dashboard/
│  │  │  ├─ profile/
│  │  │  ├─ goals/              # choose role / paste JD
│  │  │  ├─ paths/[pathId]/     # learning path, modules, tasks
│  │  │  ├─ interviews/         # list, lobby, room/[id], report/[id]
│  │  │  ├─ resume/             # builder, versions
│  │  │  └─ achievements/
│  │  ├─ admin/                 # taxonomy review, users, AI usage
│  │  └─ api/
│  │     ├─ auth/[...all]/      # Better Auth handler
│  │     ├─ inngest/            # Inngest endpoint
│  │     ├─ webhooks/vapi/      # Vapi server URL (events + tool calls)
│  │     └─ uploads/auth/       # ImageKit upload auth (token, expire, signature)
│  ├─ modules/                  # domain logic, one folder per feature
│  │  ├─ <module>/
│  │  │  ├─ actions.ts          # server actions
│  │  │  ├─ service.ts          # business logic
│  │  │  ├─ queries.ts          # DB reads
│  │  │  ├─ schemas.ts          # Zod
│  │  │  └─ components/
│  ├─ lib/
│  │  ├─ ai/                    # OpenAI client wrapper, prompts/, schemas/, usage metering
│  │  ├─ interview-provider/    # InterviewProvider interface + vapi adapter
│  │  ├─ auth.ts / auth-client.ts
│  │  ├─ db.ts, storage.ts (ImageKit), email.ts, embeddings.ts
│  ├─ inngest/                  # client + functions
│  ├─ emails/                   # React Email templates
│  └─ env.ts
└─ docs/
```

---

## 5. Feature Modules — What to Build

### 5.1 Authentication (Better Auth)
- Email + password sign-up → **6-digit OTP** sent via Resend → verify → account active. Unverified users cannot access the app area.
- Google OAuth; link to existing account when the verified email matches.
- Forgot password via OTP; change password; sign out of all sessions.
- Rate limits on OTP send/verify and sign-in attempts.
- Middleware protecting `(app)` and `admin` routes; `role` field on user (`USER`, `ADMIN`).
- Email templates: verification OTP, password reset OTP, welcome.

### 5.2 Onboarding & Profile
- Multi-step wizard (resumable — `onboardingStep` saved):
  1. Basics (name, location, current status: student / working / switching).
  2. **Import**: upload resume (PDF/DOCX) or LinkedIn PDF, or fill manually.
  3. Review AI-extracted data: experience, education, projects, certifications, skills — fully editable.
  4. Target: choose domain/role (curated list + "something else" free text) or paste a JD.
  5. Optional quick skill assessment.
- Profile page to edit everything later.

### 5.3 Resume Parsing (AI)
- Upload → ImageKit (private) → Inngest job → extract text (pdf-parse / mammoth) → OpenAI structured output → `ParsedResume` schema → stored as draft for user review.
- Extracted skills normalized to taxonomy skills via embeddings (see 5.4).

### 5.4 Domains, Roles & Skill Taxonomy
- Curated seed: domains (Frontend, Backend, Full-stack, Mobile, Data Analyst, Data Science/ML, DevOps/Cloud, QA, Cybersecurity, Product Management, UI/UX, plus non-tech like Sales, Marketing, Finance, HR) → roles → skills with target levels (1–5) and prerequisites.
- **Custom role request**: user enters any role → check existing roles by embedding similarity → if no close match, AI generates a role skill map → each skill matched/merged against existing skills (embedding similarity threshold + alias list) → new role saved as `GENERATED / UNREVIEWED` and reused for future users.
- Admin review queue: approve, edit, merge duplicates, promote to curated.

### 5.5 Skill Assessment & Gap Analysis
- Initial skill levels inferred from the profile (with evidence + confidence).
- Optional **adaptive quiz** per target role: AI-generated MCQ/short-answer questions per skill, difficulty adapts to answers; updates level and confidence.
- **Gap engine** (pure function, unit-tested): `gap = Σ over target skills of max(0, targetLevel − userLevel) × weight`, ordered by prerequisites (topological sort) and importance.
- Skill radar chart: current vs. target.

### 5.6 Goals & Learning Paths
- A user can have multiple goals (role-based or JD-based); one active at a time.
- Path generation (Inngest): gap → ordered **modules** (one per skill or skill cluster) → **tasks** per module.
- Task types: `LESSON` (curated explanation + external resources), `QUIZ` (auto-graded), `WRITTEN` (AI-graded short answer; may include code snippets reviewed by AI, no execution), `PROJECT` (mini project with checklist + AI review), `FLASHCARDS`.
- In-browser code execution tasks are out of scope for v1 (see Future Scope).
- **Task content cache**: content keyed by `(skill, type, difficulty)`; reuse before generating new.
- Module progression: modules unlock by prerequisites; completing all required tasks marks the module complete and **unlocks a topic mock interview**.
- Path regeneration when the profile changes significantly or the user falls behind.

### 5.7 Gamification
- **XP** for tasks (by type × difficulty), first-try bonuses, interview completion, streak milestones. Stored as an append-only `XpEvent` ledger; `UserStats` holds derived totals.
- **Levels** from cumulative XP (curve defined in config).
- **Daily streaks** (user timezone), streak freezes earned via XP; nightly Inngest job to evaluate streaks and send reminder emails.
- **Badges**: rule-based (first interview, 7-day streak, module mastered, score ≥ 8 in system design, etc.), rules defined in code with seeded badge records.
- **Skill tree** visualization: nodes light up as skill levels rise.
- Daily goal widget, progress rings, celebratory animations.
- Leaderboards: later.

### 5.8 AI Mock Interviews (Vapi)
See section 7 for the full integration design. User-facing pieces:
- **Interview types (v1)**: technical topic (conceptual, discussion-based), behavioral, system design (verbal), HR, mixed, **company/JD-specific**. Live coding rounds are Future Scope.
- **Entry points**: unlocked after a module, from the interviews page (practice any skill), from a JD goal.
- **Lobby**: camera/mic check, consent for recording, interview details (duration, type, difficulty).
- **Room**: video-call layout — interviewer tile (animated avatar driven by Vapi speech/volume events), candidate camera tile, live captions, timer, question progress, end-call button.
- Reconnect handling, max duration, graceful end.

### 5.9 Interview Feedback Reports
- Generated in Inngest after the call ends, from our normalized transcript + interviewer notes + plan/rubric.
- Report contents:
  - Overall score and hiring-style verdict (e.g., Strong / Lean hire / Not yet).
  - Per-question breakdown: what was asked, candidate answer summary, score against rubric, what was missing, **model answer**, timestamp link into the recording.
  - Per-skill scores → update `UserSkill` levels and confidence.
  - Communication/delivery: speaking pace (words per minute), filler words, long pauses, answer length — computed from transcript timings.
  - Strengths, improvement areas, and **recommended next tasks** (auto-added to the path).
- Report page with recording playback synced to transcript.
- Retake and compare with previous attempts.

### 5.10 Job-Description-Based Preparation
- Paste JD text (or upload PDF; URL import later).
- AI parse → company, title, seniority, responsibilities, required/preferred skills with importance, interview hints.
- Map to taxonomy (create missing skills) → gap vs. current profile → **new learning path** reusing completed work (already-mastered skills are skipped).
- Company-specific mock interview using JD context.
- "Readiness score" for that JD, updated as tasks and interviews are completed.

### 5.11 Resume Builder
- Structured resume content (JSON) generated from the profile; multiple versions.
- Templates (ATS-friendly first), live preview, PDF export stored in ImageKit.
- AI helpers: rewrite bullet points (action + impact), generate summary, **tailor to a role or JD** (keyword alignment, reorder sections), ATS check score with suggestions.
- Achievements from the platform (completed projects, mastered skills) can be added to the resume.

### 5.12 Dashboard
- Active goal, readiness %, today's tasks, streak/XP/level, next unlocked interview, recent feedback, skill radar.

### 5.13 Admin
- Taxonomy review queue (generated roles/skills), merge duplicates.
- User list, AI usage and cost per user/feature, interview sessions and failures.
- Feature flags / quotas configuration.

### 5.14 Platform Concerns
- **AI quotas** per user (daily/monthly limits on interviews and generations), enforced in the AI wrapper and interview start.
- Notifications: email (Resend) now, in-app later.
- Privacy: data export and account deletion (including ImageKit files and Vapi recordings).

---

## 6. AI Layer (OpenAI)

All calls go through `lib/ai`:

```ts
runStructured({ feature, model, system, input, schema, userId }) // → typed result, logs AiUsage
embed(texts[])                                                     // → vectors for pgvector
```

| Feature key | Input | Output schema | Runs in |
|---|---|---|---|
| `resume.parse` | Resume text | `ParsedResume` | Inngest |
| `skills.infer` | Parsed profile | `InferredSkill[]` (skill, level, confidence, evidence) | Inngest |
| `role.generate` | Role name + domain | `RoleSkillMap` | Inngest |
| `jd.parse` | JD text | `ParsedJobDescription` | Inngest |
| `assessment.questions` | Skill, level | `AssessmentQuestion[]` | Request |
| `assessment.grade` | Question, answer | `GradeResult` | Request |
| `path.generate` | Gap, profile, goal | `LearningPathPlan` (modules + tasks outline) | Inngest |
| `task.content` | Skill, type, difficulty | `TaskContent` (lesson/quiz/written/project/flashcards) | Inngest / cached |
| `task.grade` | Task, submission | `TaskGrade` | Request |
| `interview.plan` | Type, skills, level, JD, profile | `InterviewPlan` (sections, questions, rubrics, follow-up rules, time budget) | Inngest (pre-generated on unlock) |
| `interview.feedback` | Plan, transcript, interviewer notes | `FeedbackReport` | Inngest |
| `resume.rewrite` / `resume.tailor` / `resume.atsCheck` | Resume JSON, target | `ResumeContent` / `AtsReport` | Request |

- Prompts live in `lib/ai/prompts/` as versioned functions; prompt version stored with outputs.
- Embeddings for skills, roles and JD skills stored in `vector` columns; similarity via raw SQL (`<=>`) through Prisma `$queryRaw`.
- Model per feature set in config, not hard-coded.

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
Everything after the call (feedback, skills, XP) consumes only `NormalizedTurn[]` and our own records, so Vapi can be replaced later without touching downstream code.

### 7.2 Assistants
- One **base Vapi assistant per interview type** (technical, behavioral, system design, HR, mixed/company), defined in our repo (`lib/interview-provider/vapi/assistants/`) and pushed to Vapi with a sync script — prompts stay version-controlled.
- Configured with: OpenAI model, transcriber, voice, max call duration, end-call phrases, server URL (our webhook), and tools.
- Per-session data passed as **variable values / overrides + metadata `{ sessionId }`** from our server, never trusted from the client.

### 7.3 Interviewer tools (function calls to our webhook)
| Tool | Purpose |
|---|---|
| `get_next_question` | Returns the next question from the pre-generated plan, with follow-up guidance and time remaining. Keeps the interview structured. |
| `record_answer_note` | Interviewer notes a quick assessment / which rubric points were covered (helps feedback). |
| `end_interview` | Marks the session done when the plan is finished or time is up. |

### 7.4 Call lifecycle
1. **Plan ready**: when an interview is unlocked/created, Inngest generates the `InterviewPlan` ahead of time → `InterviewSession(status: READY)`.
2. **Start**: lobby → `POST /interviews/:id/start` validates quota and status → returns client start config (assistant id + overrides + metadata) → browser starts the call with the Vapi Web SDK → status `IN_PROGRESS`.
3. **During the call**:
   - Vapi SDK events drive UI: speech start/end and volume → avatar animation; transcript messages → live captions.
   - Candidate camera + mic recorded in-browser with `MediaRecorder` → uploaded to ImageKit (private) after the call using server-issued upload auth. Keep recordings short/compressed to stay within ImageKit file-size limits; split into segments if needed.
   - Tool calls hit `/api/webhooks/vapi` → verified with the Vapi server secret → routed to handlers.
4. **End**: end-of-call report webhook → store raw payload, normalized turns, call cost, Vapi recording URL (copy the recording to ImageKit since provider URLs may expire) → status `PROCESSING` → emit Inngest event `interview/completed`.
5. **Post-processing (Inngest)**: compute delivery metrics → generate feedback report → update `UserSkill` + evidence → award XP/badges → add recommended tasks → email "your report is ready" → status `COMPLETED`.
6. **Failure paths**: call dropped (allow resume within a window or mark `ABANDONED`), webhook never arrives (timeout job reconciles by fetching the call from Vapi API), report generation failure (retry, then `FAILED` with user-visible message and no quota charge).

> Exact Vapi field and event names should be confirmed against the current Vapi docs during Phase 7.

### 7.5 "Video call" experience on a voice provider
Vapi handles voice. The video-call feel comes from our UI: interviewer avatar tile animated by speech/volume events, candidate camera tile, captions, and timer. A real video avatar (e.g., a streaming avatar service) can be added later behind the same room UI.

---

## 8. Data Model (Prisma draft)

Better Auth generates/owns `User`, `Session`, `Account`, `Verification`; we extend `User` with relations and app fields.

```prisma
// ---------- Enums ----------
enum UserRole        { USER ADMIN }
enum ContentSource   { CURATED GENERATED }
enum ReviewStatus    { UNREVIEWED APPROVED REJECTED MERGED }
enum SkillSource     { RESUME SELF ASSESSMENT TASK INTERVIEW }
enum GoalType        { ROLE JOB_DESCRIPTION }
enum PathStatus      { GENERATING ACTIVE COMPLETED ARCHIVED FAILED }
enum ModuleStatus    { LOCKED UNLOCKED IN_PROGRESS COMPLETED }
enum TaskType        { LESSON QUIZ WRITTEN PROJECT FLASHCARDS }
enum TaskStatus      { LOCKED TODO IN_PROGRESS COMPLETED SKIPPED }
enum InterviewType   { TECHNICAL BEHAVIORAL SYSTEM_DESIGN HR MIXED COMPANY }
enum InterviewStatus { PLANNING READY IN_PROGRESS PROCESSING COMPLETED ABANDONED FAILED }
enum Speaker         { INTERVIEWER CANDIDATE }
enum JobStatus       { PENDING PROCESSING DONE FAILED }

// ---------- Users & profile ----------
model User {
  id             String   @id
  email          String   @unique
  emailVerified  Boolean  @default(false)
  name           String
  image          String?
  role           UserRole @default(USER)
  timezone       String   @default("UTC")
  onboardingStep Int      @default(0)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  // Better Auth relations: sessions, accounts
  profile        Profile?
  stats          UserStats?
  // ...relations to all user-owned models
}

model Profile {
  id              String  @id @default(cuid())
  userId          String  @unique
  headline        String?
  summary         String?
  location        String?
  currentStatus   String?          // student | working | switching
  yearsExperience Float?
  links           Json?            // github, linkedin, portfolio
  experiences     Experience[]
  educations      Education[]
  projects        Project[]
  certifications  Certification[]
}

model Experience    { id String @id @default(cuid()) profileId String company String title String startDate DateTime? endDate DateTime? current Boolean @default(false) description String? highlights String[] }
model Education     { id String @id @default(cuid()) profileId String institution String degree String? field String? startDate DateTime? endDate DateTime? grade String? }
model Project       { id String @id @default(cuid()) profileId String name String description String? techStack String[] url String? highlights String[] }
model Certification { id String @id @default(cuid()) profileId String name String issuer String? issuedAt DateTime? url String? }

model ResumeUpload {
  id         String    @id @default(cuid())
  userId     String
  fileId     String    // ImageKit fileId
  filePath   String    // ImageKit path (private)
  status     JobStatus @default(PENDING)
  parsed     Json?
  createdAt  DateTime  @default(now())
}

// ---------- Taxonomy ----------
model Domain {
  id     String        @id @default(cuid())
  slug   String        @unique
  name   String
  source ContentSource @default(CURATED)
  roles  Role[]
}

model Role {
  id           String        @id @default(cuid())
  domainId     String
  slug         String        @unique
  title        String
  description  String?
  source       ContentSource
  reviewStatus ReviewStatus  @default(APPROVED)
  usageCount   Int           @default(0)
  embedding    Unsupported("vector(1536)")?
  skills       RoleSkill[]
}

model Skill {
  id           String        @id @default(cuid())
  slug         String        @unique
  name         String
  aliases      String[]
  category     String?
  description  String?
  source       ContentSource
  reviewStatus ReviewStatus  @default(APPROVED)
  embedding    Unsupported("vector(1536)")?
  prerequisites SkillPrerequisite[] @relation("skill")
  requiredBy    SkillPrerequisite[] @relation("prereq")
}

model SkillPrerequisite {
  skillId        String
  prerequisiteId String
  skill          Skill @relation("skill",  fields: [skillId],        references: [id])
  prerequisite   Skill @relation("prereq", fields: [prerequisiteId], references: [id])
  @@id([skillId, prerequisiteId])
}

model RoleSkill {
  roleId      String
  skillId     String
  targetLevel Int      // 1-5
  weight      Float    @default(1)
  @@id([roleId, skillId])
}

// ---------- User skills ----------
model UserSkill {
  id         String          @id @default(cuid())
  userId     String
  skillId    String
  level      Float           // 0-5
  confidence Float           // 0-1
  updatedAt  DateTime        @updatedAt
  evidence   SkillEvidence[]
  @@unique([userId, skillId])
}

model SkillEvidence {
  id          String      @id @default(cuid())
  userSkillId String
  source      SkillSource
  refId       String?     // task attempt / interview / assessment id
  delta       Float
  note        String?
  createdAt   DateTime    @default(now())
}

model Assessment {
  id        String   @id @default(cuid())
  userId    String
  goalId    String?
  questions Json
  answers   Json?
  result    Json?
  createdAt DateTime @default(now())
}

// ---------- Goals, JDs, paths ----------
model JobDescription {
  id        String    @id @default(cuid())
  userId    String
  company   String?
  title     String?
  rawText   String
  parsed    Json?
  status    JobStatus @default(PENDING)
  skills    JobDescriptionSkill[]
  createdAt DateTime  @default(now())
}

model JobDescriptionSkill {
  jobDescriptionId String
  skillId          String
  targetLevel      Int
  importance       Float   // required vs preferred
  @@id([jobDescriptionId, skillId])
}

model Goal {
  id               String   @id @default(cuid())
  userId           String
  type             GoalType
  roleId           String?
  jobDescriptionId String?
  isActive         Boolean  @default(true)
  readiness        Float    @default(0)
  createdAt        DateTime @default(now())
  paths            LearningPath[]
}

model LearningPath {
  id        String       @id @default(cuid())
  userId    String
  goalId    String
  title     String
  status    PathStatus   @default(GENERATING)
  progress  Float        @default(0)
  modules   PathModule[]
  createdAt DateTime     @default(now())
}

model PathModule {
  id          String       @id @default(cuid())
  pathId      String
  skillId     String
  order       Int
  title       String
  status      ModuleStatus @default(LOCKED)
  completedAt DateTime?
  tasks       Task[]
}

model TaskContent {               // reusable, cached across users
  id         String   @id @default(cuid())
  skillId    String
  type       TaskType
  difficulty Int
  content    Json
  promptVer  String
  createdAt  DateTime @default(now())
  @@index([skillId, type, difficulty])
}

model Task {
  id        String     @id @default(cuid())
  moduleId  String
  contentId String
  order     Int
  xp        Int
  required  Boolean    @default(true)
  status    TaskStatus @default(LOCKED)
  attempts  TaskAttempt[]
}

model TaskAttempt {
  id         String   @id @default(cuid())
  taskId     String
  userId     String
  submission Json
  score      Float?
  passed     Boolean
  feedback   Json?
  createdAt  DateTime @default(now())
}

// ---------- Gamification ----------
model UserStats {
  userId         String    @id
  totalXp        Int       @default(0)
  level          Int       @default(1)
  currentStreak  Int       @default(0)
  longestStreak  Int       @default(0)
  streakFreezes  Int       @default(0)
  lastActiveDate DateTime?
}

model XpEvent {
  id        String   @id @default(cuid())
  userId    String
  amount    Int
  reason    String   // TASK_COMPLETED, INTERVIEW_COMPLETED, STREAK_BONUS...
  refId     String?
  createdAt DateTime @default(now())
  @@index([userId, createdAt])
}

model Badge     { id String @id @default(cuid()) key String @unique name String description String icon String }
model UserBadge { userId String badgeId String awardedAt DateTime @default(now()) @@id([userId, badgeId]) }

// ---------- Interviews ----------
model InterviewSession {
  id               String          @id @default(cuid())
  userId           String
  type             InterviewType
  difficulty       Int
  moduleId         String?
  goalId           String?
  jobDescriptionId String?
  status           InterviewStatus @default(PLANNING)
  plan             Json?
  provider         String          @default("vapi")
  providerCallId   String?         @unique
  startedAt        DateTime?
  endedAt          DateTime?
  durationSec      Int?
  audioFileId      String?         // provider recording copied to ImageKit
  videoFileId      String?         // candidate camera recording (ImageKit)
  costCents        Int?
  rawEndReport     Json?
  turns            InterviewTurn[]
  artifacts        InterviewArtifact[]
  report           FeedbackReport?
  createdAt        DateTime        @default(now())
}

model InterviewTurn {
  id         String  @id @default(cuid())
  sessionId  String
  index      Int
  speaker    Speaker
  text       String
  startMs    Int
  endMs      Int
  questionId String?   // links to plan question
}

model InterviewArtifact {
  id        String   @id @default(cuid())
  sessionId String
  kind      String   // NOTE (v1); CODE | WHITEBOARD | CODE_RUN in future scope
  content   Json
  atMs      Int
  createdAt DateTime @default(now())
}

model FeedbackReport {
  id              String    @id @default(cuid())
  sessionId       String    @unique
  status          JobStatus @default(PENDING)
  overallScore    Float?
  verdict         String?
  summary         String?
  strengths       Json?
  improvements    Json?
  deliveryMetrics Json?
  items           FeedbackItem[]
  createdAt       DateTime  @default(now())
}

model FeedbackItem {
  id          String  @id @default(cuid())
  reportId    String
  questionId  String?
  skillId     String?
  question    String
  answerSummary String
  score       Float
  comment     String
  missing     String[]
  idealAnswer String
  startMs     Int?
}

// ---------- Resume ----------
model Resume {
  id                String   @id @default(cuid())
  userId            String
  title             String
  templateKey       String
  targetRoleId      String?
  targetJobDescId   String?
  content           Json     // structured resume
  pdfFileId         String?          // ImageKit
  atsScore          Float?
  version           Int      @default(1)
  updatedAt         DateTime @updatedAt
}

// ---------- Platform ----------
model AiUsage {
  id           String   @id @default(cuid())
  userId       String?
  feature      String
  model        String
  inputTokens  Int
  outputTokens Int
  costMicros   Int
  latencyMs    Int
  createdAt    DateTime @default(now())
  @@index([userId, feature, createdAt])
}
```

(Relations, foreign keys, `onDelete` rules and indexes to be finalized in Phase 0/each phase.)

---

## 9. Background Jobs (Inngest)

| Event / schedule | Function |
|---|---|
| `resume/uploaded` | Extract text → parse → infer skills → save draft |
| `role/requested` | Generate role skill map → dedupe skills → save role |
| `jd/submitted` | Parse JD → map skills → compute gap → trigger path generation |
| `path/requested` | Generate path outline → resolve/generate task content → activate path |
| `module/completed` | Unlock next modules → generate interview plan → award XP |
| `interview/completed` | Copy recordings → delivery metrics → feedback report → skill updates → XP/badges → email |
| `interview/reconcile` (delayed) | If no end report arrived, fetch call from provider and finish/abandon |
| Cron (hourly per timezone) | Streak evaluation, streak-at-risk reminder emails |
| Cron (daily) | Cleanup orphaned uploads, AI usage rollups |

---

## 10. Security & Privacy
- All AI and provider keys server-side only; Vapi public key only in the browser.
- Webhook verification (Vapi server secret); idempotent handlers keyed by provider call id/event.
- Authorization checks on every server action (user owns the resource).
- ImageKit: private key server-side only; uploads authenticated with short-lived server-issued signatures; resumes and recordings uploaded as private files and served via signed URLs with short expiry.
- Explicit recording consent before each interview; retention policy for recordings.
- Rate limits: auth, AI generation endpoints, interview starts.
- Account deletion cascades DB rows, ImageKit files and provider recordings.
- Prompt-injection hygiene: user-provided resume/JD text is treated as data inside prompts; outputs are schema-validated.

---

## 11. Build Phases (ordered by dependency)

Each phase lists what "done" means.

### Phase 0 — Foundation
Next.js + TypeScript, Tailwind, shadcn/ui, ESLint/Prettier, Prisma + Postgres + pgvector, typed env, Sentry, PostHog, ImageKit client + upload auth route, Resend client, Inngest setup, AI wrapper with usage logging, CI (lint, typecheck, test).
**Done when:** app deploys, DB migrates, a test Inngest job and a test AI call run and log usage.

### Phase 1 — Authentication
Better Auth with email/password + OTP verification, Google OAuth, password reset, protected routes, email templates, rate limits.
**Done when:** a user can sign up, verify via OTP email, sign in with email or Google, reset password.

### Phase 2 — Onboarding, Profile & Resume Parsing
Wizard, resume upload + AI parsing + review screen, manual profile editing.
**Done when:** uploading a resume produces an editable, saved structured profile.

### Phase 3 — Taxonomy & Domains
Seed curated domains/roles/skills/prerequisites, embeddings, custom role generation + skill dedupe, admin review queue.
**Done when:** user can pick a curated role or type any role and get a stored skill map.

### Phase 4 — Skill Profile, Assessment & Gap
Skill inference from profile, adaptive quiz, gap engine, skill radar.
**Done when:** user sees current vs. target levels and a prioritized gap list.

### Phase 5 — Learning Paths & Tasks
Path generation, modules/tasks UI, task content cache, all v1 task types with grading (auto for quizzes, AI for written/project), progress tracking, module unlock rules.
**Done when:** user can complete a path module end-to-end with graded tasks.

### Phase 6 — Gamification & Dashboard
XP ledger, levels, streaks + reminders, badges, skill tree, dashboard.
**Done when:** completing tasks visibly moves XP/level/streak and awards badges.

### Phase 7 — AI Mock Interviews (Vapi)
Interview plan generation, provider abstraction + Vapi adapter, assistant sync script, lobby, interview room UI (avatar, camera, captions), tools webhook, candidate recording upload, end-of-call handling, reconciliation, quotas.
**Done when:** user completes a live voice interview from an unlocked module and the session, transcript and recordings are stored.

### Phase 8 — Feedback Reports
Feedback generation, delivery metrics, report UI with synced playback, skill updates, recommended tasks, retake/compare.
**Done when:** a detailed report appears after every interview and the skill profile updates.

### Phase 9 — JD-Based Preparation
JD input + parsing, mapping, gap vs. existing progress, new path reusing completed work, company-specific interview, readiness score.
**Done when:** pasting a JD produces a tailored path and a JD-specific interview.

### Phase 10 — Resume Builder
Resume generation from profile, templates, editor, AI rewrite/tailor/ATS check, versions, PDF export.
**Done when:** user exports a tailored PDF resume for a role or JD.

### Phase 11 — Platform & Admin
AI quotas, admin panel (users, taxonomy, AI cost, interview failures), data export/deletion, email preferences.
**Done when:** admins can monitor cost and content; users can manage their data.

### Future Scope (not in v1)
- **Live coding interview round**: shared Monaco editor in the interview room, code snapshots exposed to the interviewer (`get_code_snapshot` tool), code execution (`run_code` tool), `CODING` interview type.
- **Code execution for learning tasks**: `CODING` task type with test cases run by a sandboxed execution engine (e.g., Judge0 / Piston).
- **System design whiteboard** shared with the interviewer.
- In-house real-time interview stack (replacing Vapi), real video avatar interviewer, camera-based delivery analysis, leaderboards, payments/subscriptions, in-app notifications, JD URL import, community/peer mock interviews, mobile app.
