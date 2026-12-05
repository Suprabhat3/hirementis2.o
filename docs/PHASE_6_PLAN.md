# Phase 6 — Gamification & Dashboard: build plan

Expands Phase 6 of [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (§ 5.8, § 5.12, § 5.13, § 9) into something we can build from. Where the two disagree, this doc is newer.

**Done when** (from the main plan):
- Completing tasks visibly moves XP, level and streak.
- The dashboard shows today's tasks and credits.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Timezone | **Detected from the browser.** `User.timezone` is never set today, so everyone is on UTC. A small client component on signed-in pages reads `Intl.DateTimeFormat().resolvedOptions().timeZone` and saves it through a server action when it differs from the stored value. There's no settings UI yet. |
| Active day | **At least one task completed** in the user's local day. Interviews count from Phase 7. Failed attempts, skips and adaptation don't count. |
| Streak freezes | **Earned through XP and used automatically.** One freeze for every 500 XP crossed, holding at most 2. A missed day uses a freeze if one is held; otherwise the streak resets. |
| Reminder emails | **Streak at risk**, at most one a day, only when the streak is ≥ 2 and today isn't done yet. Every email has a **one-click unsubscribe** link (signed token) that sets `User.streakEmails = false`. |
| Backfill | **None.** Everyone starts at 0 XP, level 1, streak 0 when Phase 6 ships. Earlier `Task.completedAt` rows are not rewarded. |
| XP extras | **First-try bonus:** +50% of the task's XP, rounded, when a graded task (QUIZ, WRITTEN, PRACTICE, PROJECT) passes on its first scored attempt. **Item bonus:** +50 XP when a roadmap item completes. **Streak milestones:** +25 at 3 days, +50 at 7, +100 at 30. |
| Readiness | **Roadmap progress for now.** The dashboard shows `Roadmap.progress` (required items done) as "Ready X%". `Goal.readiness` is set from it so later phases can refine it. Interview feedback changes the formula in Phase 8. |
| Suggested interview, recent feedback | **Left out.** They're built in Phases 7–8 where the data exists. No placeholder cards. |
| Badges | After the MVP. The `Badge`/`UserBadge` tables stay untouched. |
| Leaderboards | After the MVP. |

---

## 2. Data model changes (one migration)

`UserStats`, `XpEvent`, `Badge` and `UserBadge` exist but have never been written to, so they can be reshaped freely.

```prisma
enum XpReason {
  TASK_COMPLETED      // refId = taskId
  FIRST_TRY_BONUS     // refId = taskId
  ITEM_COMPLETED      // refId = roadmapItemId
  STREAK_MILESTONE    // refId = "<days>:<streak start date>", e.g. "7:2026-12-01"
  INTERVIEW_COMPLETED // Phase 7; refId = interview session id
}

model XpEvent {
  id        String   @id @default(cuid())
  userId    String
  amount    Int
  reason    XpReason          // was String
  refId     String            // now required: every award has a source
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, reason, refId]) // an award can never be given twice
  @@index([userId, createdAt])
}

model UserStats {
  userId          String    @id
  totalXp         Int       @default(0)
  level           Int       @default(1)
  currentStreak   Int       @default(0)
  longestStreak   Int       @default(0)
  streakFreezes   Int       @default(0)
  streakStartedOn DateTime? @db.Date // first day of the current streak (milestone refIds)
  lastActiveDate  DateTime? @db.Date // last local day with activity, or a day a freeze covered
  streakEmailedOn DateTime? @db.Date // local day the last at-risk email went out
  updatedAt       DateTime  @updatedAt
  user            User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([lastActiveDate])
}

model User {
  // …existing fields
  streakEmails Boolean @default(true) // cleared by the unsubscribe link
}
```

`UserStats` is created lazily (upsert) the first time a user earns XP. The dashboard treats a missing row as zeros.

---

## 3. Config (`src/modules/gamification/config.ts`)

```ts
export const XP = {
  firstTryBonusRatio: 0.5,
  itemCompleted: 50,
  streakMilestones: { 3: 25, 7: 50, 30: 100 } as Record<number, number>,
};
// Task XP stays in TASK_XP (src/modules/learning/tasks.ts) and is copied onto Task.xp.

export const FREEZE = { xpPerFreeze: 500, maxHeld: 2 };

/** Total XP needed to reach a level: 50·L·(L−1). L2 = 100, L3 = 300, L4 = 600, L5 = 1000, L10 = 4500. */
export function xpForLevel(level: number) { return 50 * level * (level - 1); }
export function levelForXp(xp: number) { /* largest L with xpForLevel(L) ≤ xp */ }

export const STREAK_EMAIL = { localHour: 19, minStreak: 2 }; // 7pm local time
```

For scale: a typical item (lesson, quiz, flashcards, one personal task) earns about 65–90 task XP, plus 50 for finishing the item and first-try bonuses. That's roughly level 3 after the first two items.

---

## 4. Lifecycle

### 4.1 Awarding XP (in the same transaction as the completion)

XP is plain DB writes, so it's awarded **inside the existing completion transaction**, with no Inngest event. That way a task can never end up completed without its XP, and the result can go straight back to the task page.

`src/modules/gamification/award.ts`:

```ts
awardXp(tx, userId, awards: { reason, refId, amount }[], now): Promise<AwardResult>
// AwardResult = { gained, totalXp, level, levelUp: boolean, streak, streakExtended: boolean, freezesEarned }
```

1. `xpEvent.createMany({ skipDuplicates: true })`. The unique `(userId, reason, refId)` turns a retry into a no-op, and only rows actually inserted count toward `gained`.
2. Upsert `UserStats`, add `gained` to `totalXp`, recompute `level`.
3. Freezes: `floor(newXp / 500) − floor(oldXp / 500)` added, capped at `maxHeld`.
4. Return what changed so the UI can show it.

Hook points (all in `src/modules/learning/progress.ts`):

- **`completeTask`** checks the `updateMany` count. Only when it moved the task to `COMPLETED` (count 1) does it award `TASK_COMPLETED` (`task.xp`), then `FIRST_TRY_BONUS` when the task is graded and has exactly one scored attempt, and that attempt passed.
- **`completeItemIfDone`** awards `ITEM_COMPLETED` when it completes the item.
- Both then call **`touchStreak`** (4.2) once per transaction.
- `completeTask` returns the combined `AwardResult` (or `null` when nothing was awarded). `saveAttempt` and `finishUngraded` add it to the action state.

Not rewarded: skipped tasks or items, a first-try bonus on adaptive follow-ups that are `required = false` (they still earn their `Task.xp`, since they're real work), and re-completing a task that's already `COMPLETED`.

Timezone changes westward can make "today" earlier than `lastActiveDate`. That counts as already active, never as a broken streak.

The order matters for locks. Completion already holds the roadmap and item locks (`lockActiveItem`). `UserStats` is locked after them with `SELECT … FOR UPDATE` (via the upsert), always in that order, so two items finishing at once queue up instead of deadlocking.

### 4.2 Streaks (`src/modules/gamification/streak.ts`)

The local day is `today = localDate(now, user.timezone)`, a `YYYY-MM-DD` date computed with `Intl.DateTimeFormat`. No new date library.

**`touchStreak(tx, userId, now)`**, called on activity:

| `lastActiveDate` | Effect |
|---|---|
| = today | nothing |
| = yesterday | `currentStreak + 1` |
| older or null | `currentStreak = 1`, `streakStartedOn = today` |

Then it sets `lastActiveDate = today`, updates `longestStreak`, and when `currentStreak` hits a milestone (3, 7, 30) awards `STREAK_MILESTONE` with refId `"<days>:<streakStartedOn>"`. A new streak can earn the same milestone again; the same streak can't.

**Missed days** are handled by the hourly cron (4.3), not on activity, so the dashboard is right even for users who don't come back. For each user with `currentStreak > 0` and `lastActiveDate < yesterday` (local):
- each fully missed day uses one freeze and moves `lastActiveDate` forward one day (a covered day keeps the streak but doesn't add to it);
- when freezes run out first, `currentStreak = 0` and `streakStartedOn = null`.

This is idempotent, so a late or repeated cron run just catches up.

**Reading** (dashboard, task page): the streak shown is `currentStreak` when `lastActiveDate ≥ yesterday`, otherwise 0. That covers the gap before the cron runs. "Today done" is `lastActiveDate = today`.

### 4.3 Hourly cron (`streak-evaluate`, `TZ=UTC 5 * * * *`)

One Inngest function, `retries: 2`:

1. **step `settle-missed-days`:** loads users with `currentStreak > 0` and a `lastActiveDate` older than two UTC days ago, or older than one day ago, which covers every timezone. It applies 4.2's missed-day rule in batches of 200, one short transaction per user.
2. **step `find-at-risk`:** loads candidates with `streakEmails = true`, `emailVerified = true`, `currentStreak ≥ 2`, and `lastActiveDate` = their local yesterday. Then it keeps only users whose local hour is `19` and whose `streakEmailedOn ≠ local today`, and sends one `streak/at-risk` event each with id `streak-at-risk:<userId>:<localDate>` (Inngest dedupes it).

A second function, **`streak-at-risk-email`** (trigger `streak/at-risk`, `retries: 3`, concurrency 5), re-checks the conditions. Then it sets `streakEmailedOn` first, with a conditional `updateMany`, so a retry can't send twice, and sends with `sendEmail`. If email isn't configured, `sendEmail` already skips with a warning.

Timezones with :30 or :45 offsets hit local hour 19 at :30 or :45 UTC. The cron runs at :05, so they're checked once per hour, during whichever UTC hour contains their local 19:xx. That's acceptable.

### 4.4 Timezone capture

- **`src/components/app/timezone-sync.tsx`** (client): on mount, compares the browser timezone with a `serverTimezone` prop and, if different, calls `saveTimezone(tz)` once per page load. It's mounted in `AppHeader`, so every signed-in page has it.
- **`saveTimezone`** (`src/modules/profile/actions.ts` or a new `src/modules/account/actions.ts`): `requireUserId`, validates with `new Intl.DateTimeFormat("en", { timeZone })` in a `try` (rejecting anything that throws or is over 64 chars), then updates `User.timezone`. It does not `revalidatePath`; the next navigation picks it up.
- Changing timezone never rewrites streak history. The next `touchStreak` simply uses the new local day.

### 4.5 Unsubscribe

- Token: `base64url(userId) + "." + HMAC-SHA256(BETTER_AUTH_SECRET, "streak-unsub:" + userId)`, built in `src/modules/gamification/unsubscribe.ts` and compared with `timingSafeEqual`. It doesn't expire; it only ever turns emails *off*.
- **`/unsubscribe?token=…`** page: "Stop streak reminders?" with one button (a server action form), then "Done. You won't get streak reminders." There's no sign-in required. A GET never changes anything, so link scanners can't unsubscribe people.
- **`POST /api/email/unsubscribe?token=…`** handles RFC 8058 one-click from mail clients. The email sets `List-Unsubscribe: <https://…/api/email/unsubscribe?token=…>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. `sendEmail` gains an optional `headers` param.
- Email template `src/emails/streak-at-risk.tsx`, in the existing `auth.tsx` email style: "Your N-day streak ends tonight", the next task's title with a link to it (or the roadmap), the freeze count when any are held ("A freeze will cover today if you miss it"), and the unsubscribe link in the footer. Plain, no guilt copy.

### 4.6 Readiness

`unlockDependents` already writes `Roadmap.progress`. In the same `updateMany`, it also sets the active goal's `readiness = progress` (via `roadmap.goalId`). The dashboard reads `Goal.readiness`.

---

## 5. Routes and UI

Every component reuses DESIGN.md's **Progress and rewards** vocabulary: streak pill (Amber Wash, flame icon plus text), level pill (Mint Wash), pine bar with `role="progressbar"`, XP toast (`role="status"`, earn motion once), and a 150ms fade under reduced motion. Nothing is icon-only; every number has a visible label.

### 5.1 Dashboard (`/dashboard`) — restructured

The order follows the question "what should I do now?":

1. **Greeting row:** "Hi, Name." plus the **stats strip**:
   - streak pill "5-day streak" (with "· 1 freeze" when held);
   - level pill "Level 3";
   - a level bar "180 / 300 XP to level 4";
   - "Today: done" or "Today: 1 task keeps your streak".

   This is the daily goal widget from § 5.8.
2. **Today** (only when a roadmap is ACTIVE): up to **3 next tasks**, as stones with their state, type, estimated minutes and "+XP". They're the TODO/IN_PROGRESS tasks of IN_PROGRESS items, in item order then task order. When there are none, it shows the next AVAILABLE item with a pine **Start** link (the one pine button on the page). When everything is done, it shows the roadmap-complete state.
3. **Goal and roadmap:**
   - the target role;
   - "Ready 42%" with its bar (readiness);
   - the current phase title;
   - the next 2–3 items (title, status, est. hours);
   - "Open roadmap".

   It replaces the current roadmap/goal bits in `ProfileSummaryView`. With no goal or roadmap, it keeps today's "Create my roadmap" stone.
4. **Credits:** "1 roadmap · 2 interviews left · resets 14 Jan". As built, it's the existing `creditsSummary` line, kept under the path stone rather than in a separate card.
5. **Profile:** the existing résumé-like paper sheet, now lower down and unchanged.

Loading: the existing Suspense fallback is extended to match the new layout. Queries go in a new `src/modules/gamification/queries.ts` (`loadStats`) and `src/modules/learning/queries.ts` (`loadTodayTasks`), run in the page's `Promise.all`.

### 5.2 Finishing moments (task page)

- `LearningActionState` gains `award?: AwardResult`. After a completing submission, the task page shows an **XP toast**: "+25 XP", plus "First try +12" and "Item done +50" lines when they apply.
- When `levelUp`, the toast reads "Level 4 reached".
- When `streakExtended`, it adds "6-day streak", with the streak pill using the earn motion once.
- When a milestone was hit, it adds "+50 XP for a 7-day streak".
- It disappears with the result card, not on a timer, so screen readers and slow readers don't lose it.
- As built, the item's task rows show "+N XP" (`Task.xp`) on open tasks only. Done tasks show no XP because completions from before Phase 6 earned none (no backfill).

### 5.3 App header

It gets a compact streak pill and level pill on wide screens (text, not icons), linking to `/dashboard`. Mobile shows the streak pill only. The data comes from the same `loadStats`, through the header's existing session lookup.

### 5.4 New routes

| Route | Purpose |
|---|---|
| `/unsubscribe` | Confirm page for streak emails (public, no layout chrome beyond the brand) |
| `POST /api/email/unsubscribe` | RFC 8058 one-click |

---

## 6. Code layout

```
src/modules/gamification/
  config.ts           XP, FREEZE, level curve, STREAK_EMAIL
  award.ts            awardXp (ledger + stats + freezes)
  streak.ts           localDate, touchStreak, settleMissedDays
  queries.ts          loadStats (display streak rule, level progress)
  unsubscribe.ts      sign / verify token
  streak-job.ts       streak-evaluate (cron) + streak-at-risk-email
src/emails/streak-at-risk.tsx
src/components/app/timezone-sync.tsx
src/components/gamification/  stats-strip, streak-pill, level-pill, xp-toast, level-bar
src/app/dashboard/  page.tsx (restructured), today-tasks.tsx, goal-card.tsx, credits-card.tsx
src/app/unsubscribe/page.tsx
src/app/api/email/unsubscribe/route.ts
```

Changed:
- `progress.ts`: award hooks, readiness write.
- `actions.ts`: return `award`.
- `src/inngest/events.ts`: `streakAtRisk`.
- `src/inngest/functions.ts`: register the two functions.
- `src/lib/email.ts`: optional `headers`.
- `src/lib/auth.ts`: `streakEmails` as a non-input additional field, if the session needs it; otherwise read from the DB.
- `AppHeader`: pills and timezone sync.
- `ProfileSummaryView`: the goal and roadmap parts move out.

---

## 7. Build order

1. Migration and schema (§ 2). Generate the client, then `pnpm db:deploy` after review.
2. `config.ts`, `streak.ts` (`localDate` and `touchStreak`), and `award.ts`.
3. Hooks in `progress.ts`, and `award` returned through `actions.ts`.
4. Timezone sync and the `saveTimezone` action.
5. `queries.ts`, the gamification components, and the dashboard restructure.
6. The task-page XP toast and the header pills.
7. Cron and email: events, the two functions, the template, and unsubscribe (token, page, route).
8. Static checks: `tsc` and lint. Plan review against this doc.

Steps 2–3 and 4 are independent. Step 5 needs 2. Step 7 needs 2.

---

## 8. Manual test checklist (after the build)

- [ ] Fresh user: the dashboard shows Level 1, 0 XP, "Today: 1 task keeps your streak", and today's tasks from the roadmap.
- [ ] Finishing a lesson shows "+10 XP". The streak becomes 1 and the dashboard shows "Today: done".
- [ ] A quiz passed first try gives +20 and "First try +10". A quiz passed on the second try gives +20 only.
- [ ] Submitting a completed task again gives no XP, and no duplicate `XpEvent` rows appear.
- [ ] Finishing the last required task gives the "Item done +50" line. The level-up toast appears when crossing 100 XP.
- [ ] Two tasks completed in parallel tabs: both awarded, totals correct, no deadlock.
- [ ] The browser timezone is saved on first visit (check `User.timezone`), and the streak day follows it.
- [ ] With `lastActiveDate` set to 3 days ago, 1 freeze and streak 5: the cron uses the freeze for one day, then resets the streak to 0.
- [ ] Reaching day 3 awards +25 once. Re-running the cron or completing more tasks that day doesn't repeat it.
- [ ] Set `lastActiveDate` to yesterday, streak 4, and local time in the 19:00 hour: one email is sent. A second cron run that hour sends none.
- [ ] The unsubscribe link opens the confirm page. A GET alone changes nothing; the button sets `streakEmails = false`. The one-click POST works.
- [ ] Without `RESEND_API_KEY`, the cron logs the "emails are skipped" warning once and doesn't fail.
- [ ] Reduced motion: the toast and pills fade, with no scaling.

---

## 9. Open questions

None yet. Answers so far are recorded in § 1.

## 10. Build notes

- Migration `20261205140000_gamification`.
- The header pills show once a user has any XP or streak.
- The dashboard stats strip shows while a roadmap is ACTIVE, or once there's XP.
- Lesson and flashcard forms stay mounted after completion, so the XP toast survives the page refresh.
