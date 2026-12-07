# Phase 8 — Interview Feedback Reports: build plan

Expands Phase 8 of [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (§ 5.10, § 7.4 step 5, § 9) into something we can build from. Where the two disagree, this doc is newer. Builds on [PHASE_7_PLAN.md](PHASE_7_PLAN.md).

**Done when** (from the main plan):
- A detailed report appears after every interview long enough to count.
- The user's skills, goal readiness and roadmap update from it.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Where the report runs | A **separate Inngest job** (`interview-report`), after `interview-finish`. The session becomes `COMPLETED` as soon as the transcript is saved, so the transcript shows right away. The report has its own status (`FeedbackReport.status`: PENDING → PROCESSING → DONE / FAILED). |
| Which calls get a report | Calls that were **charged** (connected ≥ 2 minutes and the candidate spoke). Shorter calls show "This call was too short for a report." Failed calls have no report. |
| Scores | The AI scores each **asked** question 0–10 against that question's rubric. **The code** works out the overall score (the mean of the question scores, weighted by each question's planned minutes) and the verdict, so the same answers always give the same verdict. **Strong** ≥ 7.5, **Lean hire** ≥ 5.5, otherwise **Not yet**. Questions the call never reached aren't scored. They're listed as "Not reached". |
| Score tags | Always a number with a word (DESIGN.md › Feedback): ≥ 7.5 "strong", ≥ 5.5 "fair", otherwise "gap". |
| Delivery metrics | **Worked out in code, with no AI**, from the transcript timings: pace (words per minute), answer length, pauses before answering, and verbal crutches. |
| Filler words | Vapi's Deepgram transcriber has no setting that keeps "um" / "uh", so we stay on Deepgram and count **verbal crutches** ("basically", "you know", "I mean", "sort of", "kind of", "actually", "literally", and "like" when it stands between commas). The detector also counts um / uh / er / hmm, so it picks them up if a future transcriber keeps them. |
| Skills | Each skill score moves `UserSkill.level` **towards** what the interview showed, up or down: `level += 0.4 × (score/2 − level)`. Confidence goes up by 0.15 (max 1). A skill not in the user's list is created at the interview level with confidence 0.3. Each change is written as `SkillEvidence` (`source: INTERVIEW`, `refId: sessionId`). |
| Follow-up tasks | 0–2 **optional** personal tasks, written in the same AI call as the report. They go on the **interview's roadmap item** when it has one, even if that item is already completed (it isn't reopened). Otherwise they go on the **current item** of the active roadmap (the first IN_PROGRESS item, else the most recently completed one). With no active roadmap, they appear only in the report. They're free, and they don't use up the task-grading follow-up limit. |
| Readiness | `Goal.readiness = 0.6 × roadmap progress + 0.4 × (mean overall score of the goal's last 3 reports / 10)`. With no reports it stays at roadmap progress. It's recomputed on every report and every roadmap progress change. |
| Comparison | **Earlier attempts** means earlier reports with the same type and the same topic (same library module for item interviews, the same topic text, case-insensitive, for typed topics, or any behavioral interview). Shows the overall change, per-skill changes and delivery changes against the last attempt, plus a short score history. **Retake** opens the new-interview form prefilled (it uses a credit). |
| Playback | **Fully synced.** One audio player. The transcript highlights the line being played and keeps it in view while "Follow audio" is on. Clicking a line, or a question's "Play from here", seeks the audio. |
| Report fails | Up to 3 retries. After that the report is FAILED, **the interview credit is refunded**, and the page shows "We couldn't write your report" with a free **Try again** (at most 3 a day, `DAILY_LIMITS.reportRetries`). |
| Email | "Your interview report is ready", sent once when the report is DONE, to verified users. It's a direct result of something the user did, so it has no unsubscribe toggle. |

---

## 2. Data model changes (one migration)

```prisma
model FeedbackReport {
  // …existing fields
  skillScores    Json?          // [{ name, score, evidence }]
  followUpItemId String?        // roadmap item the follow-up tasks were added to
  promptVersion  String?
  error          String?        // failure reason shown to the user
  attempts       Int      @default(0)  // Try again presses in the current 24 h
  retriedAt      DateTime?
  completedAt    DateTime?
  updatedAt      DateTime @updatedAt  // stuck-report recovery
  @@index([status, createdAt])
}

model Task {
  // …existing fields
  interviewSessionId String?   // set for follow-ups added by an interview report
  interviewSession   InterviewSession? @relation(fields: [interviewSessionId], references: [id], onDelete: SetNull)
  @@index([interviewSessionId])
}
```

- `FeedbackItem` already has everything we need (`questionId`, `skillName`, `score`, `comment`, `missing`, `idealAnswer`, `startMs`).
- `InterviewTurn.questionId` is filled from the report (§ 4.2), so the transcript can be grouped by question.
- `deliveryMetrics` holds `DeliveryMetrics` (§ 3) with a `version`.

---

## 3. Delivery metrics (`src/modules/feedback/delivery.ts`, pure functions)

Input: `InterviewTurn[]` in order. Consecutive candidate turns are merged into one **answer**.

| Metric | How | Verdict words |
|---|---|---|
| Pace | candidate words ÷ candidate speaking minutes | < 110 "slow", 110–170 "steady", > 170 "fast" |
| Answer length | mean seconds per answer, and the longest | < 20 s "brief", 20–150 s "balanced", > 150 s "long" |
| Pauses before answering | gap from the end of the interviewer's turn to the candidate's start. Count of gaps > 5 s, plus the median gap. | median ≤ 3 s "quick", ≤ 6 s "considered", more "long" |
| Verbal crutches | count per 100 candidate words, plus the top 3 | < 2 "rare", 2–4 "noticeable", > 4 "frequent" |

- **Speaking time needs real turn ends.** The normaliser currently sets `endMs` to the next turn's start. It will use Vapi's per-message `endTime` (epoch ms) or `duration` when present (*verify against the saved fixture*). Without them, pace and pauses are `null` and the UI hides those rows instead of guessing.
- Each row gets a **gap meter**: a bar with an Ink tick at the target. The fill is copper only when the value is outside the good band.

---

## 4. The report job

### 4.1 Trigger

`settleSession` (finish job) creates `FeedbackReport { status: PENDING }` in the same transaction when the call was charged. It then sends `interview/report.requested { sessionId }` (event id `report:<sessionId>`).

### 4.2 `interview-report` (Inngest, keyed by session, retries 3)

1. **Claim:** PENDING (or FAILED after Try again) → PROCESSING.
2. **Input document** (`interview.feedback`, prompt `interview-feedback@1`):
   - type, focus, target role, minutes;
   - the **asked** questions from the plan (`plan.questions.slice(0, questionIndex)`), each with its rubric and minutes;
   - the transcript as numbered turns `[{ i, speaker, text, at }]`;
   - the interviewer's notes (`InterviewArtifact` NOTE);
   - the user's existing skill names, so the AI reuses them;
   - the roadmap item title and why, if there is one.
3. **Output** (`feedbackReportSchema`):
   ```ts
   { summary, questions: [{ questionId, askedAtTurn, score, answerSummary, comment, missing[], idealAnswer, skills[] }],
     skills: [{ name, score, evidence }], strengths[], improvements: [{ point, how }], followUps: PersonalTask[] }
   ```
   It's validated in code: the question ids must be exactly the asked ids, `askedAtTurn` must be an interviewer turn in range and in increasing order, and scores must be 0–10. Otherwise it raises `AiOutputError` and retries.
4. **Save** (one transaction):
   - the `FeedbackItem` rows (`startMs` from `askedAtTurn`);
   - the overall score and verdict (code), the summary, strengths, improvements and delivery metrics;
   - `InterviewTurn.questionId` for each question's span of turns;
   - skill updates (§ 1), skipped if evidence for this session already exists;
   - follow-up tasks (§ 1), with `required: false`, `reason` ("Added after your mock interview: …") and `interviewSessionId`;
   - readiness for the session's goal;
   - status DONE, `completedAt`.
5. **Email** (its own step, so a failed send doesn't rewrite the report).

`onFailure`: report FAILED with a message, credit `refundFailedCredit` (CHARGED → REFUNDED). With no OpenAI key (`AiUnavailableError`) it fails at once, the same way. A charged call where the interviewer never reached a question fails with `REPORT_NOTHING_ASKED` (refunded, no Try again).

**Recovery:** the existing `interview-recover` cron (every 15 minutes) re-sends the event for reports PENDING or PROCESSING for more than 30 minutes, for example when the finish job's send was lost. Runs are one per session, so a re-sent event behind a live run finds nothing to do.

### 4.3 Try again (`retryReport` server action)

Requires the owner, a report FAILED, and fewer than `DAILY_LIMITS.reportRetries` presses today (counted on `attempts` and the update time). It sets PENDING and sends the event with a new id. The refund stands, so a retried report is free.

---

## 5. UI

Everything sits on paper (DESIGN.md › Paper sheet). Every control has a visible text label.

### `/interviews/[id]` when COMPLETED

| Report status | Shows |
|---|---|
| no report (short call) | "This call was too short for a report", plus the transcript |
| PENDING / PROCESSING | the `report-writing` art, "Writing your report", auto-refresh, plus the transcript |
| FAILED | the `state-error` art, the reason, the credit note, **Try again** |
| DONE | the report |

**Report layout**, top to bottom:
1. **Verdict header:** the score in Bricolage ("7.4"), a verdict tag ("Lean hire"), the summary, the change since the last attempt ("+1.2 since 3 Dec"), and the verdict art (`report-verdict-*`). Then **Retake** (clay) and **Back to roadmap**.
2. **Player:** a native `<audio controls>` (accessible by default), with a **Follow audio** switch. It stays at the top of the transcript column while scrolling on wide screens.
3. **Question by question:** for each asked question: the number and prompt, a score tag, "Your answer" (summary), the comment, "What was missing" (list), "A strong answer" (collapsible `<details>`), and **Play from here**. Unreached questions are listed under "Not reached in this call".
4. **Skills:** rows with the skill name, a score tag, and the change since the last attempt.
5. **Delivery:** the four rows from § 3, each with a label, a verdict word and a gap meter. A one-line note: "Measured from your transcript's timing. Camera isn't analysed."
6. **What went well** (list) and **Try next time** (Mint Wash block, bold lead-in, DESIGN.md).
7. **Added to your roadmap:** the follow-up tasks with links to them, or "Start a roadmap to get follow-up tasks" when there's no active roadmap.
8. **Earlier attempts:** up to 5 rows (date, score tag), each linking to its report.
9. **Transcript**, synced to the player: the current line is highlighted (Mint Wash, `aria-current="true"`), and each question has a group heading.

Under `prefers-reduced-motion`, following the audio jumps instantly instead of smooth-scrolling.

### Elsewhere
- **/interviews list:** completed interviews show their score tag instead of "Completed". Pending ones show "Writing report".
- **Dashboard:** a **Recent feedback** card for the latest DONE report, with the score tag, verdict, the first "Try next time" point, and a link.
- **Item page:** follow-ups from an interview show under the existing follow-ups list with their reason. No new component is needed.

### Assets
Brief: [assets/report.md](assets/report.md): `report-writing` (loop), `report-verdict-strong`, `report-verdict-lean`, `report-verdict-not-yet` (stills), and `empty-no-reports` (still). Until they arrive, the coded stand-ins show (`ready: false` in the manifest).

---

## 6. Code layout

```
src/lib/ai/prompts/interview-feedback.ts
src/lib/ai/schemas/feedback.ts               feedbackReportSchema
src/modules/feedback/
  config.ts          thresholds, verdict and tag words, weights, crutch list
  delivery.ts        delivery metrics (pure)
  scoring.ts         overall score, verdict, score tags, skill level maths (pure)
  report-job.ts      interview-report
  apply.ts           skills, follow-up tasks, turn question ids
  actions.ts         retryReport
  queries.ts         report view, earlier attempts, recent feedback
src/modules/goals/readiness.ts               refreshReadiness(tx, goalId)
src/emails/report-ready.tsx
src/app/interviews/[id]/report/*.tsx         report sections and the synced player (client)
src/components/feedback/score-tag.tsx, gap-meter.tsx, recent-feedback.tsx
```

Changed:
- `finish-job.ts`: creates the report row and sends the event.
- `normalize.ts`: real turn ends.
- `progress.ts`: readiness goes through `refreshReadiness`.
- `adapt-job.ts`: interview follow-ups don't count towards its limit.
- `models.ts`, `events.ts`, `functions.ts`, `plans.ts` (`reportRetries`).
- The recording route: the signed URL lasts 2 hours, so seeking keeps working.
- The interviews list, dashboard, and new-interview form (`?type=&topic=&minutes=` prefill for Retake).
- `assets/README.md` and `art/manifest.ts`.

---

## 7. Build order

1. Migration, schema and config. The normaliser change.
2. Pure modules (`delivery.ts`, `scoring.ts`), the prompt and schema.
3. Report job, apply, readiness, retry action, email, and the finish-job hook.
4. UI: the report page and synced player, then the list, dashboard and Retake prefill.
5. Asset brief and manifest entries.
6. `tsc`, lint, and a review against this doc. Then the manual checklist with a real call.

---

## 8. Status (2026-12-07)

Built: everything in §§ 2–6. Migration `20261207100000_phase_8_feedback_reports` (not yet applied: run `pnpm db:migrate`). `tsc` and lint pass. Scoring, verdicts, skill maths, delivery metrics and the crutch detector were checked against sample transcripts. The checklist below needs a real call.

Still to verify against a real end-of-call fixture: that Vapi messages carry `endTime` (epoch ms). Without it, pace and pauses are hidden and only answer length and crutches show.

## 9. Manual test checklist

- [ ] A charged call: the session is COMPLETED with its transcript right away, and the report goes PENDING → DONE.
- [ ] The report lists only asked questions. "Play from here" seeks to the right moment. The overall score is the weighted mean of the question scores, and the verdict matches the thresholds.
- [ ] The transcript highlights along with playback. With Follow audio off, the page doesn't scroll by itself. Clicking a line seeks.
- [ ] Skills: existing skills move towards the interview level (up and down), new ones are created, and evidence rows have `source: INTERVIEW`. Running the job twice changes nothing.
- [ ] Follow-ups: added to the interview's item (even a completed one, which stays completed), or else to the current item, or shown only in the report with no active roadmap. Task-grading follow-ups still work on that item.
- [ ] Readiness changes on the dashboard after a report.
- [ ] A second attempt on the same topic shows changes and both attempts in its history.
- [ ] Kill the AI key: the report is FAILED, the credit is REFUNDED, and Try again works after the key is back (up to 3 times a day).
- [ ] A call under 2 minutes: no report, and the "too short" note shows.
- [ ] The report-ready email arrives once, with a link to the report.
- [ ] The page works at 360px wide, works by keyboard alone, and respects reduced motion.
