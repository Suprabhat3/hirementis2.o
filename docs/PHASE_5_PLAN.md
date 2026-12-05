# Phase 5 — Learning & Tasks: build plan

Expands Phase 5 of [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (§ 5.5, § 5.7, § 6, § 9) into something we can build from. Where the two disagree, this doc is newer.

**Done when** (from the main plan):
- A user completes a roadmap item end to end with graded tasks.
- A second user who opens the same module reuses its shared units with no new AI calls for them.
- A weak score adds a follow-up task.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Adaptation scope | **Follow-up tasks only.** A failed graded attempt adds 1–2 personal follow-up tasks to the same item, with the reason shown. Inserting a module waits for interview feedback (Phase 8). |
| PROJECT submission | **Checklist plus write-up.** The user ticks the checklist, writes a short write-up and can add a repo or demo link. The AI reviews the write-up against the checklist. The link is stored but never fetched. |
| Opening an unprepared item | **Preparing screen.** Starting an item queues the existing `roadmap-item/prepare` job. The item page shows "Getting this ready" and refreshes itself. Items are not prepared ahead of time. |
| Already built in Phase 4 | `library.unit`, `library.verify` (quiz check before `READY`, two failures mean `RETIRED`), `task.personal`, `createItemTasks` and the `personalTasks` daily limit. Phase 5 builds on these and does not rewrite them. |
| XP, levels, streaks | **Phase 6.** Phase 5 stores `Task.completedAt` and `TaskAttempt` rows, so Phase 6 can award XP and backfill it. No `XpEvent` writes yet. |
| Topic interview suggestion | **Phase 7.** The item's finished state leaves a spot for it but shows nothing yet. |
| Code execution | After the MVP. Code in answers is reviewed, not run. |

---

## 2. Data model changes (one migration)

```prisma
enum PrepareStatus {
  IDLE          // nothing queued yet (items that aren't started)
  PREPARING     // prepare job queued or running
  READY         // tasks exist
  RATE_LIMITED  // today's personal-task cap reached; nothing created
  FAILED        // job gave up (AI unavailable, retries exhausted)
}

enum ReportReason {
  WRONG_ANSWER
  INCORRECT_FACT
  BROKEN_LINK
  UNCLEAR
  OTHER
}

model RoadmapItem {
  // +
  prepareStatus      PrepareStatus @default(IDLE)
  prepareRequestedAt DateTime?
}

model Task {
  // +
  completedAt       DateTime?
  adaptedFromId     String?   @unique // the TaskAttempt that caused this follow-up; one adaptation per failed attempt
}

model TaskAttempt {
  // existing: submission Json, score Float? (0–1), passed, feedback Json?
  // +
  promptVer String? // task.grade version, null for auto-graded
}

model ContentReport {
  id            String       @id @default(cuid())
  userId        String
  libraryUnitId String
  taskId        String?      // where they reported it from
  reason        ReportReason
  note          String?      // ≤ 1000 chars
  resolvedAt    DateTime?    // review tooling is after the MVP
  createdAt     DateTime     @default(now())
  user          User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  libraryUnit   LibraryUnit  @relation(fields: [libraryUnitId], references: [id], onDelete: Cascade)

  @@unique([userId, libraryUnitId]) // one open report per user per unit; reporting again updates it
  @@index([libraryUnitId, resolvedAt])
}
```

- **Backfill in the migration:** items that already have tasks get `READY`, and head-start items without tasks get `PREPARING`.
- `ContentReport.taskId` is a plain string, not a relation, so deleting a roadmap doesn't take the report with it.

---

## 3. Config (`src/modules/learning/config.ts`, plus `DAILY_LIMITS`)

```ts
export const GRADING = {
  quizPassRatio: 0.7,      // share of questions right
  aiPassScore: 0.6,        // task.grade score, 0–1
  writtenMaxChars: 6000,
  projectWriteUpMaxChars: 8000,
};
export const ADAPT = { maxFollowUpsPerItem: 3, tasksPerAdaptation: 2 };

// in credits/plans.ts DAILY_LIMITS:
grades: 20,        // task.grade calls per 24 h (AiUsage, feature "task.grade")
adaptations: 6,    // roadmap.adapt calls per 24 h
reports: 20,       // content reports per 24 h
```

---

## 4. Lifecycle

### 4.1 Items

```
LOCKED ──(all dependsOn COMPLETED or SKIPPED)──▶ AVAILABLE ──(Start)──▶ IN_PROGRESS ──(all required tasks done)──▶ COMPLETED
                                                     │
                                                     └──(Skip, optional items only)──▶ SKIPPED
```

- **Start** (`startItem` server action): AVAILABLE → IN_PROGRESS and `startedAt` is set. If the item has no tasks, it sets `prepareStatus = PREPARING` and sends `roadmap-item/prepare`. Head-start items already have tasks, so starting them is instant.
- **Retry preparing** (`retryPrepare`): allowed from `RATE_LIMITED` or `FAILED`, or from `PREPARING` older than 15 minutes. It re-sends the event.
- **Prepare job** (existing `prepare-job.ts`, extended):
  - sets `READY` once tasks exist;
  - sets `RATE_LIMITED` when `createItemTasks` returns `rateLimited`;
  - sets `FAILED` when the AI is unavailable or from `onFailure` after retries are used up;
  - runs **one at a time per user** (concurrency key `userId`, not the item), so two items can't both pass the personal-task daily check at once. The head-start items get ready one after another;
  - carries the request time (`requestedAt`), so a late run from an old request can't overwrite the result of a newer retry.
- **Completion** runs in the same transaction that completes a task:
  - lock the item row with `SELECT … FOR UPDATE`;
  - if every `required` task is COMPLETED, mark the item COMPLETED with `completedAt`;
  - unlock dependents: LOCKED → AVAILABLE once all their `dependsOn` are COMPLETED or SKIPPED;
  - write `UserSkill` evidence (§ 4.4);
  - if every non-optional item is COMPLETED or SKIPPED, the roadmap becomes COMPLETED.
- **Skip** (`skipItem`): only for `optional` items that are AVAILABLE or IN_PROGRESS. It runs the same unlock step.
- Items on ARCHIVED or FAILED roadmaps are read-only. Every action checks `roadmap.status = ACTIVE` and ownership.

### 4.2 Tasks

| Type | What the user does | Grading | Passes when |
|---|---|---|---|
| `LESSON` | Reads it, with source links shown, then presses "Mark as done" | none | always |
| `FLASHCARDS` | Flips each card and rates it "Got it" or "Again"; "Again" cards come round once more | none | every card seen once |
| `QUIZ` | Answers every question, then submits | **auto, on the server** | correct ratio ≥ `quizPassRatio` |
| `WRITTEN` | Short answer (plain text or markdown, code allowed) | `task.grade` | score ≥ `aiPassScore` |
| `PRACTICE` | Works the exercise, then submits answer or notes | `task.grade` | score ≥ `aiPassScore` |
| `PROJECT` | Ticks the checklist, writes the write-up, optional https link | `task.grade` (write-up vs checklist) | score ≥ `aiPassScore` |

- TODO → IN_PROGRESS on the first attempt; → COMPLETED on a passing attempt, setting `completedAt`. A completed task stays completed: later attempts are kept but can't undo it.
- Retries are unlimited. Quiz retries are free. AI-graded retries count against `DAILY_LIMITS.grades`.
- Over the grading limit: nothing is graded. The page says "You've used today's 20 reviews. Your answer is still here; submit it again tomorrow". The form keeps the text.
- Non-required tasks (follow-ups) can be skipped. Required tasks can't.
- **Quiz answers never reach the browser before submitting.** The task page server component strips `answerId` and `explanation`. The server grades the quiz and returns the per-question results and explanations.

### 4.3 Grading (`task.grade`, run during the request)

- **Input:**
  - the task (shared unit content or personal task brief, steps and checklist);
  - the submission;
  - the item's `why` and the goal's target role.

  The submission is wrapped as untrusted data in the prompt.
- **Output schema `TaskGrade`:**

  ```ts
  {
    score: number,                       // 0–1
    summary: string,                     // 1–2 sentences, to the user as "you"
    strengths: string[],
    improvements: { point: string, how: string }[],
    checklist: { item: string, met: boolean, note: string }[], // PROJECT/PRACTICE; [] for WRITTEN
  }
  ```

- The score is clamped to [0, 1]. `passed` is computed by us from `aiPassScore`, never taken from the model.
- `TaskAttempt.feedback` stores the grade, and `promptVer` its version.
- **No transaction is held open during the AI call.** A review runs in three steps:
  1. A short transaction, under a per-user advisory lock, checks the daily limit and that the task can still be submitted. It then saves a placeholder attempt (`promptVer = "pending"`, no score). One placeholder younger than 90 seconds means a review is already in progress.
  2. The AI call, with no transaction open. Usage is written as soon as the call returns.
  3. A second short transaction fills in the placeholder and completes the task if it passed. If grading or saving fails, the placeholder is deleted.

  Readers of attempts ignore the placeholder because it has no score.

### 4.4 UserSkill evidence on item completion

- Find the user's skills that match the module, using the same word matching as `snapshotForTopic` against title, tags and outline topics. If nothing matches, upsert one skill named after the module title.
- For each matched skill:
  - add `SkillEvidence` with `source = TASK`, `refId` = the item id, and the note "Completed <module title>";
  - `delta` = +0.5 when the average of each graded task's **best** score on the item is ≥ 0.8 (earlier failed tries don't count against it), otherwise +0.25;
  - `level` = min(5, level + delta);
  - `confidence` = min(1, confidence + 0.1).
- Skip all of this if evidence with this `refId` already exists, so it's idempotent.

### 4.5 Adaptation (`roadmap.adapt`)

- **Trigger:** a graded attempt (QUIZ, WRITTEN, PRACTICE or PROJECT) with `passed = false` sends `task/graded` `{ attemptId, userId }`.
- **Job `adapt-task`** (concurrency key `userId`):
  - **skip if:**
    - a task with `adaptedFromId = attemptId` already exists;
    - the item already has `maxFollowUpsPerItem` follow-ups;
    - this task already produced a follow-up (one adaptation per task, not per attempt);
    - the task is already COMPLETED (a failed retake of a passed task needs no follow-up);
    - the daily `adaptations` limit is used up;
  - otherwise it calls `roadmap.adapt` with the task, the wrong quiz questions or the grader's `improvements`, the item `why` and the goal;
  - output: up to `tasksPerAdaptation` tasks in the `PersonalTask` shape, plus a `reason` ("Your quiz on joins missed LEFT vs INNER, so here's a short exercise on it");
  - inserts them with `required = false`, `reason` set, the first one with `adaptedFromId = attemptId`, and `order` after the item's last task.
- The item page shows follow-ups in their own "Added for you" group, with the reason.

### 4.6 Report a problem

- A "Report a problem" text button on every **shared** unit task (LESSON, QUIZ, FLASHCARDS). It opens a dialog with:
  - a reason (radio group);
  - an optional note;
  - "Send report".
- The server action `reportProblem` checks ownership of the task and `DAILY_LIMITS.reports`, then upserts `ContentReport` on (userId, libraryUnitId).
- `ContentReport.submittedAt` (a list of times) records each send, including a resend that updates an existing report. The daily limit counts these, so editing one report over and over still counts toward it.
- The confirmation reads "Thanks, we'll check it". No admin UI in the MVP.

---

## 5. Routes and UI

`proxy.ts` already guards `/roadmap/:path*`.

| Route | Content |
|---|---|
| `/roadmap` (existing) | Items that aren't LOCKED become links to their item page. LOCKED items show what they're waiting on, with no link. |
| `/roadmap/items/[itemId]` | Header: module title, phase, estimated hours, "Why this is here", and focus (skipped and emphasised topics). The body depends on the state below. |
| `/roadmap/items/[itemId]/tasks/[taskId]` | One page per task. The body depends on the type below. |

**Item page states:**
- **LOCKED:** waiting on <items>, with links.
- **AVAILABLE:** "Start this item" button (and "Skip" for optional items).
- **PREPARING:** "Getting this ready" with `AutoRefresh` and the status announcer.
- **RATE_LIMITED:** "come back tomorrow", plus Retry.
- **FAILED:** a message plus Retry.
- **READY:** a task list with type label, estimated minutes, status chip and a progress count ("3 of 6 done"), with follow-ups grouped under "Added for you".
- **COMPLETED:** a finished state with a summary of scores.

**Task page by type:**
- **Lesson:** sections render as markdown, with a code-highlighting style from the design system, then key points, sources as outbound links, and "Mark as done".
- **Quiz:** a radio group per question, then submit. Results show per question with explanations, then "Try again" or "Back to item".
- **Flashcards:** one card at a time. Flipping is a button, not hover. "Got it" and "Again" buttons, with an "n of m" count.
- **Written and practice:** brief, steps, and a textarea with a char count; submit shows the grade panel.
- **Project:** brief, steps, checklist checkboxes, the write-up, an optional link field, then submit and the grade panel.
- **Grade panel:** pass or fail with the score out of 10 ("Passed · 7/10"), summary, strengths, improvements and checklist results.
- Every page has "Back to item" and "Next task". Shared-unit tasks also have "Report a problem".

**UI rules:**
- Sage Clay tokens and components only (`docs/DESIGN.md`).
- No purple, no gradients, no icon-only controls.
- Visible labels, error focus management, live regions for grading results.
- Works from 360 px wide.
- Markdown is rendered safely: no raw HTML; links get `rel="noopener noreferrer"` and open in a new tab.

---

## 6. Code layout

```
src/lib/ai/
  models.ts                 + "task.grade", "roadmap.adapt"
  schemas/tasks.ts          + taskGradeSchema, adaptationSchema
  prompts/task-grade.ts     new (versioned)
  prompts/roadmap-adapt.ts  new (versioned)
src/inngest/events.ts       + taskGraded
src/inngest/functions.ts    + adaptTaskJob
src/modules/learning/
  config.ts                 GRADING, ADAPT
  queries.ts                loadItemView, loadTaskView (strips quiz answers)
  progress.ts               completeTask(tx,…), completeItemIfDone, unlockDependents, recordSkillEvidence
  grading.ts                gradeQuiz (pure), gradeWithAi
  actions.ts                startItem, retryPrepare, skipItem, markLessonDone, finishFlashcards,
                            submitQuiz, submitWritten, submitProject, skipTask
  adapt-job.ts              adaptTaskJob
  reports.ts                reportProblem action
  prepare-job.ts            (extend: prepareStatus writes, onFailure)
src/app/roadmap/items/[itemId]/page.tsx
src/app/roadmap/items/[itemId]/tasks/[taskId]/page.tsx
src/components/learning/    item-header, task-list, lesson-view, quiz-form, flashcard-deck,
                            written-form, project-form, grade-panel, report-problem, markdown
```

- Markdown rendering: check for an existing renderer first. If one is needed, install the latest `react-markdown` with pnpm, with raw HTML disabled.
- Pure logic (`gradeQuiz`, unlock rules, skill delta) stays in plain functions with no database calls. There are no unit tests in this phase (§ 9).

---

## 7. Build order (multi-agent)

1. **Contracts (one agent, done first, nothing else starts until it's done):**
   - the migration and schema changes;
   - config and daily limits;
   - AI feature keys, schemas and prompts;
   - the `taskGraded` event;
   - `learning/queries.ts` view types;
   - function signatures in `progress.ts`, `grading.ts` and `actions.ts` with `throw new Error("TODO")` bodies.

   `prisma generate` and typecheck must pass before moving on.
2. **Three parallel builders:**
   - **A, grading and adaptation:** `grading.ts`, the submit actions, `adapt-job.ts`, and the prompt wording.
   - **B, progress and reports:** `progress.ts`, start, skip and retry actions, prepare-job changes, `reports.ts`, the roadmap view link changes in queries, and the migration backfill check.
   - **C, UI:** both new pages, `components/learning/*`, and the roadmap list links. Builds against the view types from step 1.
3. **Review (parallel):**
   - correctness and races: double submits, completion locks, idempotent adaptation;
   - security: quiz answer leaks, ownership checks, prompt injection through submissions, markdown XSS;
   - UI and accessibility against `DESIGN.md` and the UI rules above.
4. **Fixer:** applies the confirmed findings. Then typecheck, lint and `prisma validate`.
5. **Me:** apply the migration (`pnpm db:deploy`, with your go-ahead), update `IMPLEMENTATION_PLAN.md` Phase 5 to "(built)", and hand over a manual test checklist.

---

## 8. Manual test checklist (after the build)

1. Start a head-start item: tasks appear right away.
2. Start a later item: the preparing screen shows, then tasks appear without a reload.
3. Lesson: the sources open. Mark it done and the progress count moves.
4. Quiz:
   - view the page source and confirm there are no answers in it;
   - fail it: you see the results, and a follow-up appears under "Added for you" within a minute;
   - pass it on retry.
5. Flashcards: work through them with the keyboard only.
6. Written: a weak answer fails with useful improvements; a good one passes.
7. Project: tick the checklist, add the write-up and a link; the review mentions the checklist items.
8. Finish every required task:
   - the item becomes COMPLETED;
   - its dependents unlock on `/roadmap`;
   - a `SkillEvidence` row exists.
9. A second account with a roadmap using the same module: opening it adds no `library.unit` rows to `AiUsage`.
10. Report a problem on a lesson: a `ContentReport` row exists, and reporting again updates it.
11. Daily limits: lower `grades` to 1 locally. The second submission shows the come-back-tomorrow message and keeps the text.

---

## 9. Settled questions

- **Grade display:** a score out of 10, shown as "7/10", with the summary and feedback (the 0–1 score × 10, rounded).
- **Unit tests:** no Vitest. Checks are typecheck, lint, `prisma validate` and the manual checklist in § 8.
- **Flashcards:** spaced repetition waits until after the MVP. "Got it" and "Again" ratings are stored on the attempt in case we want them later.
