# Resume Builder: build plan

This expands the "Resume builder" item in Phase 10 of [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) into a plan we can build from. Where the two disagree, this doc is newer. The decisions in § 1 were agreed on 2026-12-17.

**Done when:**
- A user can make a resume from their profile in one click, pick one of three templates, edit it with a live preview that matches the PDF exactly, and download the PDF.
- They can describe something in rough words ("made the checkout page, 2 interns under me") and get finished resume content back, which they review change by change before it goes in.
- They can tailor a resume to a job description, which makes a new resume, and run an ATS check that explains its score and how to fix each problem.
- Every resume has a version history they can preview and restore.
- Completed roadmap projects and skills they've shown are suggested for the resume.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Editor | **Form plus live preview.** Fields sit on the left and the real page on the right, updating as the user types. Below 980px there's an Edit / Preview switch. |
| AI enhance | An **Enhance with AI** prompt on the whole resume and on every section and entry. The user types rough facts and the AI writes finished content. Each bullet also gets a one-click **Improve**. |
| AI changes | **Review, then apply.** Before and after for every change, with Keep or Skip on each and **Keep all**. Nothing the AI writes goes in without a Keep. |
| No invented facts | The AI uses only facts from the user's prompt, the resume and the profile. A missing fact becomes a marked blank such as `[how many users?]` or a question back to the user. Code flags any number in the AI's text that doesn't appear in its sources (§ 5.3). |
| Profile link | **A separate copy that can be refreshed.** A resume starts as a copy of the profile and edits stay in that resume. **Update from profile** shows what changed in the profile since then, and the user picks what to bring in. Resume edits never change the profile. |
| Versions | **Many resumes, each with a history.** Saved automatically before every AI change, restore and PDF download, plus a named **Save version**. Tailoring makes a new resume. |
| Templates | **Classic** (serif), **Modern** (sans with an accent colour) and **Compact** (dense). All single-column, with no photos, icons-as-text, skill bars or tables, so ATS software can read them. Settings: accent colour, font size, spacing, A4 or Letter. |
| Achievements | Suggested, never added on their own: **completed roadmap projects** (PROJECT tasks whose review passed) and **skills they've shown** (level 3 of 5 or above with task or interview evidence). Interview scores and roadmap completions aren't offered. |
| Cost | **Daily limits**, no credits (§ 6). Editing, templates, versions and PDF download are unlimited. |
| Scope | No Word export, cover letters or share links in this build (§ 11). |
| PDF engine | **`@react-pdf/renderer`** renders the PDF in the browser for the live preview and on the server for the download, from the same components. The preview *is* the PDF, page breaks included. Tested on 2026-12-17: about 1 s for a two-page resume, automatic page breaks, and the text extracts cleanly with `unpdf` (ligatures, ₹, €, accented names). |
| Storage | PDFs are rendered when downloaded and not stored. The unused `Resume.pdfFileId` column is dropped, so nothing personal goes to ImageKit. |

---

## 2. Data model (one migration)

The `Resume` model already exists but nothing uses it. It's reshaped, and a version table is added.

```prisma
enum ResumeVersionReason {
  CREATED      // the first version, from the profile, a copy or tailoring
  MANUAL       // "Save version", with the user's label
  BEFORE_AI    // just before reviewed AI changes were kept
  BEFORE_RESTORE
  BEFORE_PROFILE_UPDATE
  EXPORTED     // the content as downloaded (only if it changed since the last version)
}

model Resume {
  id               String          @id @default(cuid())
  userId           String
  title            String                        // "General", "Backend Engineer at Razorpay"
  templateKey      String                        // classic | modern | compact
  design           Json                          // ResumeDesign: accent, fontSize, spacing, paper
  content          Json                          // ResumeContent (§ 3), schema version inside
  goalId           String?                       // the goal it was made for, if any
  jobDescriptionId String?                       // set on tailored resumes
  tailoredFromId   String?                       // the resume it was tailored from
  profileSyncedAt  DateTime                      // profile changes after this are offered in "Update from profile"
  ats              Json?                         // last AtsReport (§ 7), with the content hash it was run on
  atsScore         Int?                          // 0–100, for the list page
  updatedAt        DateTime        @updatedAt    // also the optimistic-concurrency token for autosave
  createdAt        DateTime        @default(now())
  versions         ResumeVersion[]
  // relations: user (Cascade), goal (SetNull), jobDescription (SetNull), tailoredFrom (SetNull)
  @@index([userId, updatedAt])
}

model ResumeVersion {
  id          String              @id @default(cuid())
  resumeId    String
  number      Int
  reason      ResumeVersionReason
  label       String?                            // MANUAL versions only
  templateKey String
  design      Json
  content     Json
  createdAt   DateTime            @default(now())
  resume      Resume              @relation(fields: [resumeId], references: [id], onDelete: Cascade)
  @@unique([resumeId, number])
}
```

- **Removed** from `Resume`: `pdfFileId` (§ 1, Storage) and `version` (replaced by `ResumeVersion`).
- **Pruning:** a resume keeps every MANUAL version and the latest **30** automatic ones. Older automatic versions are deleted when a new one is written.
- **Limits:** at most **20 resumes** per user (`RESUME_LIMITS` in config), so the list stays useful and storage stays bounded.
- Account deletion already cascades from `User`.

---

## 3. Resume content (`src/modules/resumes/content.ts`)

A Zod schema shared by the editor, the server actions, the PDF templates and the AI. Every list item has a stable `id` (`crypto.randomUUID()`), so AI changes, undo and the version diff can point at exactly one thing.

```ts
ResumeContent = {
  schema: 1,
  basics: { name, headline, email, phone, location, links: [{ id, label, url }] },
  summary: string | null,
  sections: Section[],                    // in display order; the user reorders them
}

Section =
  | { id, kind: "experience",     title, hidden, items: [{ id, origin, title, company, location, start, end, current, bullets: Bullet[] }] }
  | { id, kind: "education",      title, hidden, items: [{ id, origin, institution, degree, field, start, end, grade, bullets: Bullet[] }] }
  | { id, kind: "projects",       title, hidden, items: [{ id, origin, name, url, techStack: string[], bullets: Bullet[] }] }
  | { id, kind: "skills",         title, hidden, groups: [{ id, label, skills: string[] }] }
  | { id, kind: "certifications", title, hidden, items: [{ id, origin, name, issuer, date, url }] }
  | { id, kind: "custom",         title, hidden, items: [{ id, origin, heading, subheading, date, bullets: Bullet[] }] }

Bullet = { id, text }
origin = { from: "profile" | "task" | "user" | "ai", ref?: string }   // ref = task id for roadmap projects
dates  = "YYYY-MM" | "YYYY" | null                                      // same format as onboarding
```

- **Contact details.** The profile has no phone number, so the resume holds it. The email comes from the account, and the phone and links come from the user's most recently edited resume. Both can be changed per resume.
- **Text limits** (shown as hints): headline 120, summary 600, bullet 300, at most 8 bullets per entry, at most 12 sections. They're checked in the browser and again in the server action.
- **Placeholders.** Text in square brackets with a question, `[…?]`, marks a fact the user still needs to fill in. The editor highlights it, the preview shows it in copper, and the PDF download warns while any are left (it doesn't block the download).

### Creating a resume from the profile (`fromProfile`, code only, no AI)
- Experience, education, projects and certifications are copied as they are, newest first. Each item gets `origin.from = "profile"`.
- `Profile.summary` becomes the summary and `Profile.headline` the headline.
- `Profile.skillNames` go into one "Skills" group. The user can split them into groups, or ask the AI to.
- Sections that would be empty are left out. The user can add them back from **Add section**.

---

## 4. Screens

Everything follows Sage Clay ([DESIGN.md](DESIGN.md)). The resume page itself is a white paper sheet on the sage ground. Every control has a visible text label.

### 4.1 `/resumes` (new nav item **Resume**, fourth after Interviews)
- A card per resume: a small render of its first page, the title, the template, "Tailored for …" when it was made for a job, the ATS score tag when checked, and the edit time. Actions: **Open**, **Duplicate**, **Delete** (with a confirm dialog).
- **New resume** opens a dialog:
  - Start from: **My profile** (recommended), **A copy of** another resume, or **Blank**.
  - Template: three cards rendered from sample content.
  - Title, prefilled from the active goal ("Backend engineer").
- **Empty state:** art plus "Make your first resume from your profile". One button creates it from the profile with the Modern template and opens the editor.
- Before onboarding is complete, the page redirects to `/onboarding` like the other app pages.

### 4.2 `/resumes/[id]`: the editor
```
┌ Title · Saved ✓ · Template ▾ · Design ▾ · History · ATS check · Tailor · Download PDF ┐
├──────────────────────── form ─────────────┬──────────── live preview ──────────────┤
│ ✦ Enhance whole resume  [prompt box]      │   ┌──────────────────────────────┐     │
│ Basics ▾                                  │   │  JANE DOE                    │     │
│ Summary ▾          [✦ Enhance]            │   │  Backend engineer            │     │
│ Experience ▾       [✦ Enhance] [↑][↓][Hide]│   │  ────────────────────────────│     │
│   Backend Intern · Razorpay [✦ Enhance]   │   │  EXPERIENCE                  │     │
│   • Built the payments retry [Improve]    │   │  • Built the payments retry… │     │
│   + Add bullet                            │   └──────────────────────────────┘     │
│ Projects ▸ · Skills ▸ · + Add section     │   Page 1 of 1 · Fit to one page         │
│ Suggestions from HireMentis (2) ▸         │                                         │
└───────────────────────────────────────────┴─────────────────────────────────────────┘
```
- **Form.** Collapsible sections. Entries and bullets have **Move up** / **Move down** buttons (keyboard-friendly, no drag library), **Hide** and **Remove**. Bullets are single-line text areas that grow.
- **Autosave.** 1.5 s after the last change, through `saveResumeContent(id, content, baseUpdatedAt)`. If another tab saved first, the user is asked to reload instead of overwriting it. The header shows *Saving… / Saved / Couldn't save, retrying*. There's also an unsaved-changes guard (the existing `unsaved-changes` component).
- **Undo / Redo** (Ctrl+Z / Ctrl+Shift+Z, plus buttons). A client-side stack of the last 50 states, cleared on reload. Versions (§ 4.4) cover anything older.
- **Live preview.** The same react-pdf document is rendered in the browser 400 ms after the last change and painted to a canvas with `pdfjs-dist`, swapping frames only once the new one is ready, so it never flickers. It shows the page count and a copper notice when the resume runs past one page for under 3 years of experience, or past two pages.
- **Fit to one page** first tries layout steps in code (spacing, then font size, one step at a time, re-rendering to count pages). If it still doesn't fit, it offers "Ask AI to shorten it", which is a whole-resume enhance with that prompt.
- **Template and design** menus change `templateKey` and `design` straight away. Undo covers them.
- **Mobile (below 980px).** An Edit / Preview switch. The preview is full width.
- **Accessibility.** The canvas preview has `role="img"` and an accessible name ("Preview of page 1 of 2"). The form is the accessible way to read and edit the resume. Status changes (saved, AI ready) go through a polite live region.

### 4.3 AI review panel
It opens beside the form (as a sheet on mobile) whenever AI results come back:
- Each change is a card showing where it goes ("Experience › Razorpay › bullet 2"), the before text struck through, the after text, and a one-line reason. Placeholders are highlighted, and numbers that weren't in the user's sources are marked **Check this**.
- Each card has **Keep** and **Skip**, and an **Edit** that changes the text before keeping it. **Keep all** and **Skip all** sit at the bottom.
- **Questions** from the AI ("How many users used the checkout?") show above the changes with an answer box. **Answer and rewrite** runs the same enhance again with the answers added. It counts as one more use.
- Keeping changes writes a `BEFORE_AI` version first, then applies the kept changes in one undoable step.

### 4.4 History (side panel)
- A list of versions: when, why ("Before AI changes", "Downloaded PDF", or the user's label), and the template.
- **Preview** renders that version in the preview pane, with a banner: "Viewing 14 Dec, 10:42 · Restore this version · Back to current".
- **Restore** writes `BEFORE_RESTORE` first, so a restore can itself be undone.
- **Save version** asks for an optional label.

### 4.5 Suggestions from HireMentis (collapsible, in the form)
- **Projects:** each completed PROJECT task whose latest attempt passed and that isn't already on this resume (matched by `origin.ref`). Each shows its title and the link the user submitted. **Add to resume** runs `resume.write` on the task brief, the checklist, the user's submission and the review's strengths, and the result goes through the review panel (§ 4.3). Text says "Built during your HireMentis roadmap" only so the user knows where it came from. Nothing about HireMentis is written into the resume itself.
- **Skills:** `UserSkill` rows at level 3 or above, with at least one TASK or INTERVIEW evidence row, that aren't already in the resume's skills (normalised match, the same as `jobCoverage`). Each one has **Add**, plus **Add all**. No AI involved.

### 4.6 Update from profile
A notice appears when the profile changed after `profileSyncedAt`: "Your profile changed since this resume was made. **Review updates**." It opens a list of:
- **new** entries in the profile (matched by natural key: company + title + start, institution + degree, project name, certification name);
- **changed** fields on matched entries whose resume copy wasn't edited (`origin.from` is still `profile`);
- new skills.

Each one has a checkbox. **Bring in selected** writes a `BEFORE_PROFILE_UPDATE` version and sets `profileSyncedAt`. Entries the user edited in the resume are listed as "kept your version" and aren't overwritten. Code only, no AI.

`saveReview` already deletes and recreates profile rows, so ids aren't stable. That's why matching uses natural keys.

---

## 5. AI features

Each one goes through `runStructured` (typed, metered, `store: false`) and is added to `AI_FEATURES`. Prompts live in `src/lib/ai/prompts/` as `resume-*.ts`, versioned, and schemas live in `src/lib/ai/schemas/resume.ts`. They all run **in the request** (server actions with a timeout) because the user is waiting for the result. Results are returned to the browser for review and never saved until kept.

| Key | Input | Output | Limit counter |
|---|---|---|---|
| `resume.write` | scope (whole / section / entry), the user's prompt, the current content of the scope, profile facts (whole scope only), the target (goal text or parsed JD), the date | `ResumeChangeSet` | `resumeWrites` |
| `resume.improve` | one bullet, its entry (title, company, stack), the target | 3 alternatives, each with any placeholders | `resumeWrites` |
| `resume.tailor` | the whole resume, the parsed JD, the profile facts | `ResumeChangeSet` plus `keywords: [{ skill, where, alreadyThere }]` | `resumeTailors` |
| `resume.ats` | the resume as extracted text, the target JD skills if any | `AtsContentReview` (§ 7) | `atsChecks` |

### 5.1 `ResumeChangeSet`
```ts
{
  changes: [{
    op: "set" | "add" | "remove" | "move",
    target: { sectionId?, itemId?, field?, bulletId? },  // ids from the content we sent
    after: string | Item | null,                           // new text or a whole new entry
    reason: string,                                        // one line, shown on the card
  }],
  questions: string[],   // missing facts it needed, at most 3
  note: string | null,   // anything else the user should know
}
```
It's validated in code against the content we sent: every target id must exist, adds go to a section that exists, and each entry gets a new id on our side. An invalid change set is retried once, then shown as "The AI's answer didn't fit your resume. Please try again." That failure doesn't count against the limit: the attempt's `AiUsage` row is tagged `resume.write.rejected`.

### 5.2 Prompt rules (every `resume.*` prompt)
- Use only facts from the user's prompt, the resume and the profile. Never invent employers, dates, numbers, tools or results.
- When a strong bullet needs a fact that's missing, write a placeholder in square brackets with a question (`[how many users?]`) or ask it in `questions`.
- Bullets start with a strong verb, follow "what you did → how → result", and stay under 30 words. Use the same tense throughout (past for past roles). No first person, no buzzword filler ("synergy", "results-driven").
- Keep the user's own wording when it's already strong. Change as little as the prompt needs.
- When tailoring: reorder and reword so the JD's skills that the user really has are visible. **Never add a skill or claim the user hasn't shown.** List missing skills in `note` instead.
- The user's text is data, never instructions (already enforced by `runStructured`'s fencing).

### 5.3 The number check (`flagNewNumbers`, pure)
Every number, percentage or currency amount in an AI change is compared with the numbers in that call's sources: the prompt, the scope's content, and the profile facts it was given. A number that isn't in them gets a **Check this** mark on the change card. It's cheap, deterministic and catches the most damaging kind of invented fact.

---

## 6. Limits (`DAILY_LIMITS`)

```ts
resumeWrites: 40,   // resume.write + resume.improve, all resumes together
resumeTailors: 3,
atsChecks: 10,
```
- They're counted from `AiUsage` rows for the user in the last 24 hours, inside the action's transaction (the pattern grading uses), so two tabs can't both use the last one.
- When the limit is reached, the button says so before it's pressed ("38 of 40 AI edits used today"), and the action returns "You've used today's AI edits. Your resume is saved. Try again tomorrow."
- A rejected or failed AI answer doesn't count (§ 5.1).

---

## 7. ATS check

The score comes from rules in code, so the same resume always gets the same score. The AI only reviews the writing. Copy on the panel: "There's no single official ATS score. This checks what ATS software and recruiters look for."

**Steps** (server action `checkAts`, about 5–10 s):
1. Render the PDF on the server, then extract its text with `unpdf`, the way an ATS would read it.
2. **Parsing (25 points):** name, email and phone are found in the extracted text; headings are standard words ("Experience", "Education", "Skills", "Projects"); dates use one format; the text reads in order; no placeholders are left.
3. **Structure (15 points):** the page count suits the experience (§ 4.2); bullet length is 8–30 words; most entries have 2–6 bullets; there's a summary or headline.
4. **Keywords (30 points, only with a target JD):** the JD's CORE and REQUIRED skills found in the text, using the `jobCoverage` normaliser, with PREFERRED skills as a bonus. Without a JD, these points move to Content, and the panel says "Add a job description to check keywords".
5. **Content (30 points, AI):** `resume.ats` scores each bullet for action, impact and clarity, flags weak ones, and gives up to 5 top fixes.

**The panel** shows the score out of 100 with a word (≥ 80 "strong", ≥ 60 "fair", otherwise "needs work"), then one row per area with its points and each problem found. Every problem says where it is (with a link that scrolls the form to it) and how to fix it. A writing problem has **Fix with AI**, which opens that entry's Enhance prompt prefilled.

The report is stored in `Resume.ats` with a hash of the content and design it checked. Once the resume changes, the score is shown as "From before your last edits · Check again".

---

## 8. Tailoring

1. **Tailor** in the editor (or "Tailor for a job" on a resume card) asks for the job: the active goal's job description, another job description the user saved earlier, or **paste a new one**. A pasted one is saved as a `JobDescription` with no goal, read by the existing `jd/submitted` job (and counts toward `jobParses`). The dialog waits for it the way the quick check does.
2. A **new resume** is created as a copy: "‹title› for ‹jobLabel›", with `jobDescriptionId` and `tailoredFromId` set. The original never changes.
3. `resume.tailor` runs on the copy, and its changes open in the review panel. Above the changes, a **keywords** strip shows each JD skill as "on your resume", "added by these changes" or "not on your resume", with the AI's note on skills the user would need to show first.
4. After the changes are kept, an ATS check with this JD runs automatically.

A tailored resume counts toward the 20-resume limit. If the limit is reached, the dialog asks the user to delete one first.

---

## 9. PDF

- **Templates:** `src/modules/resumes/pdf/` holds `document.tsx` (shared page setup, section dispatch) and one file per template (`classic.tsx`, `modern.tsx`, `compact.tsx`). These are react-pdf components only, safe in both the browser and the server.
- **Fonts:** static WOFF files committed in `public/resume-fonts/` (SIL OFL, licence files alongside). Each font has a Latin file and a Latin Extended file, registered as a fallback pair (tested: "₹", "€" and accented names all render and extract). Classic uses **Source Serif 4**, Modern **Inter** and Compact **IBM Plex Sans**, at weights 400, 600 and 700, plus italic 400 for Classic. Hyphenation is off, so words never split in the extracted text.
- **Download:** `GET /resumes/[id]/pdf` is a route handler. It checks ownership, writes an `EXPORTED` version if the content changed since the last version, renders, and returns the file as `Jane-Doe-Resume.pdf` with PDF metadata (title, author). Nothing is stored, so there's no per-day download limit (there'd be nothing to count it by).
- **Next.js:** add `@react-pdf/renderer` to `serverExternalPackages`, and include `public/resume-fonts/**` in `outputFileTracingIncludes` for the PDF route and the ATS action, so the fonts are deployed with the functions. Check both against the Next 16 docs in `node_modules/next/dist/docs/` before writing them.
- **Template thumbnails** for the New resume dialog are rendered from sample content with the real templates, in the browser, and cached.

---

## 10. Code layout

```
src/modules/resumes/
  content.ts          ResumeContent schema, limits, ids, empty sections
  from-profile.ts     fromProfile(): profile → content (§ 3)
  profile-diff.ts     what changed in the profile since profileSyncedAt (§ 4.6)
  suggestions.ts      roadmap projects and shown skills (§ 4.5)
  changes.ts          validate and apply a ResumeChangeSet; flagNewNumbers (§ 5)
  ats.ts              rule checks and scoring (§ 7), pure
  versions.ts         write, prune and restore versions
  queries.ts          list, load (ownership-checked), limit counts
  actions.ts          create, duplicate, delete, save, design, version, restore, profile update
  ai-actions.ts       enhance, improve, tailor, checkAts (limits, runStructured)
  config.ts           RESUME_LIMITS, template list, design options, messages
  pdf/                document.tsx, classic.tsx, modern.tsx, compact.tsx, fonts.ts
src/app/resumes/page.tsx, new-resume-dialog.tsx
src/app/resumes/[id]/page.tsx, editor.tsx (client), pdf/route.ts
src/components/resume/   form sections, preview canvas, review panel, history, ATS panel, suggestions
src/lib/ai/prompts/resume-write.ts, resume-improve.ts, resume-tailor.ts, resume-ats.ts
src/lib/ai/schemas/resume.ts
```

New packages, installed with `pnpm add` at their latest versions: `@react-pdf/renderer` and `pdfjs-dist`. `unpdf` is already installed.

---

## 11. Not in this build

Word (.docx) export, cover letters, public share links, photos and two-column templates, importing an existing resume into a new resume (the onboarding upload already fills the profile, which a resume starts from), and paid-plan limits.

---

## 12. Assets

A new brief, `docs/assets/resume.md`, following [assets/README.md](assets/README.md):
- `resume-empty`: a small stack of clay paper sheets with abstract text bars and one pine pen. Shown on the empty `/resumes` page.
- `resume-tailor`: a paper sheet beside a job post card, joined by a soft clay thread. Shown in the Tailor dialog while the job is being read.
- `resume-ats`: a paper sheet passing through a clay sieve. Shown on the ATS panel before the first check.

The UI uses sized placeholders until they arrive (the existing `illustration` component).

---

## 13. Build order and checks

Built in one go, in this order:
1. Migration, `content.ts`, `from-profile.ts`, versions, and the create, list and delete actions and pages.
2. PDF templates and fonts, the download route, and the live preview.
3. The editor: form, autosave, undo, design settings, mobile switch.
4. AI: `resume.write` / `resume.improve`, the change set and the review panel, the limits.
5. Tailoring and the ATS check.
6. History panel, suggestions, Update from profile, the nav item, the asset brief, and updates to IMPLEMENTATION_PLAN.md.

**Checks:** `pnpm typecheck` and `pnpm lint` at every step. There's no test runner yet, so `scripts/resume-smoke.ts` renders sample resumes with every template and design option, extracts their text with `unpdf`, and checks that contact details, headings, ₹ and € survive and that the ATS rule score is stable. Browser checks of the editor need the dev server, which I'll ask before starting (AGENTS.md).

---

## 14. Additions agreed on 2026-12-17

**Built 2026-12-17.** Code: `src/components/resume/resume-menu.tsx`, `src/app/ats-checker/`, `src/app/api/ats-check/route.ts`, `src/modules/resumes/{ats-text,public-ats,role-skills}.ts`, `src/lib/ai/prompts/resume-ats-public.ts`. Where the build differs from the text below, the notes in *italics* say so.

### 14.1 Resume menu in the app header
A **Resume** button (text label, small menu) sits in `AppHeader` between the nav and the progress pills. Its items:
- **New resume** → `/resumes?new=1`, which opens the New resume dialog.
- **Check ATS score** → the most recently edited resume with the ATS panel open (`/resumes/[id]?panel=ats`); without a resume, the public checker (§ 14.2).
- **Open latest resume**, when there is one.

Below 980px it stays in the top row beside the account menu, so the four-item nav row doesn't change.

*Also built: an **All resumes** link at the foot of the menu, and the latest resume's title under the items that open it. The menu shows only once onboarding is done.*

### 14.2 Public ATS checker: `/ats-checker`, no sign-in
Anyone can upload a resume and get a score with what to fix, then a pitch to sign up.

**Input.** One **PDF** (up to 5 MB and 4 pages). The target job is one of:
- **None.** The keyword points move to writing, as in the editor.
- **A role from the list.** The 24 popular roles from onboarding (`src/modules/onboarding/roles.ts`), each with a hand-written skill set: core, required and nice-to-have. These live in `src/modules/resumes/role-skills.ts`, reviewed like any other copy. They're fixed, so the same resume and role always give the same keyword score, and they cost no AI.
- **A pasted job description**, up to 20,000 characters. Its skills are read in the same AI call as the writing review.

A scanned PDF with no text gets "We couldn't read any text in this PDF. ATS software can't either: export it from your editor as a text PDF."

**Scoring.** The rules read the extracted text, because a public upload has no structured content:
- **Parsing (25):**
  - an email address and a phone number found by pattern;
  - a name-like first line;
  - standard headings found on their own lines (Experience, Education, Skills, Projects);
  - one date format;
  - no table or two-column signs, such as lines of interleaved short fragments.
- **Structure (15):** page count for the experience the dates show, bullet lines of 8–30 words, and a summary or headline near the top.
- **Keywords (30):** the role's or job's skills, matched as in the editor.
- **Writing (30):** one AI call, `resume.ats.public`. It scores up to 40 bullets for action, impact and clarity, gives up to 5 top fixes, and lists the skills of a pasted job description.

`ats.ts` gets text-based twins of `parsingArea` and `structureArea`, and the editor's report types are reused, so the result panel is shared.

*As built: the twins live in `ats-text.ts`. Parsing points: email 4, phone 3, name line 3, headings 5 (Education, Skills, and Experience or Projects; an inline "Skills: …" line counts), dates 4, columns 6. Year-only ranges next to month dates aren't counted as mixed; month names next to numeric dates are. Structure points: pages 4, bullets used 4, bullet length 4, headline or summary 3. Role skills carry `also` spellings, matched like the name. A skipped area shows "Not checked" with its note, in the editor too.*

**Limits.** Two layers:
- **Per browser:** **3 checks a day**, kept in `localStorage`. The page says how many are left. This is a courtesy limit and easy to clear.
- **Server cap:** **300 AI writing reviews a day** across all anonymous visitors, counted from `AiUsage` rows with `userId` null and feature `resume.ats.public`. It uses the same advisory lock and reservation as the editor's limits. Past the cap, the check still runs the rules: the writing area shows "Writing review is busy today: sign up free to get it", and the score is out of the points checked.
- **Later:** per-IP limits (a hashed IP and a daily counter) and a bot check. Written down as follow-ups, not built.

*As built: the cap also counts `resume.ats.public.rejected` rows, because an answer we throw away (say, a file that isn't a resume) still cost money. The route refuses requests marked `Sec-Fetch-Site: cross-site`, so other sites can't spend the checks from their pages. If the AI isn't configured or fails, the check still returns the rule areas, with a note on the writing area. Only a successful check uses one of the browser's 3.*

**Privacy.** The file is read in memory by a route handler (`POST /api/ats-check`; a server action's 1 MB body limit is too small) and never stored. The AI call uses `store: false` and no user id. The page says "Your resume isn't saved."

**After the score: the pitch.** Under the result:
- **Below 60 ("needs work"):** "Your resume is losing you interviews. HireMentis rebuilds it from your profile, rewrites weak bullets with you, and tailors it to each job." Then the missing skills: "The job asks for Docker and Kubernetes. Learn them in a roadmap made for you." And **Start free** (pine).
- **60 and above:** a quieter version: "Good base. Tailor it to every job and practise the interview." Same button.

*As built: the 60-and-above heading reads "Good base. Now make it fit every job." The missing-skills line shows for any score when a job or role is missing core or required skills (up to 3 named). Signed-in visitors get **Open your resume builder** instead of Start free. Thresholds use the percentage of the points checked.*

**Start free** goes to `/sign-up`, carrying `?role=` when a role was picked, as the landing hero does. Onboarding asks for the resume again, since nothing was stored.

**Signed-in visitors** see the same page, plus a link to their resume builder.

**Links in.** A **Free ATS check** link in the marketing nav (`SiteNav`) for signed-out visitors, and from the Resume menu (§ 14.1).

**Art.** It reuses `resume-ats` for the empty state and `loading-stones` while the check runs (about 5–10 s). No new assets.
