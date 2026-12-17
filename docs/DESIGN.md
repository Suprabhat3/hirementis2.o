---
name: HireMentis
description: Sage Clay. A light, moulded-clay system where an element's material tells you what to do with it.
colors:
  ground: "#E4ECE6"
  raised: "#EDF3EE"
  sunken: "#DCE6DF"
  paper: "#FFFFFF"
  paper-tint: "#F6F9F7"
  ink: "#11241D"
  ink-2: "#3E534A"
  ink-3: "#52665E"
  pine: "#0E6B56"
  pine-ink: "#0B4A3B"
  pine-deep: "#12392F"
  pine-key: "#1D4D40"
  stage: "#0E2C24"
  mint: "#9FE6C8"
  mint-wash: "#D3ECE0"
  on-pine-muted: "#D4F3E6"
  on-dark: "#EAF3EE"
  on-dark-muted: "#B6CBC2"
  amber: "#F6C77F"
  amber-wash: "#FBE9CF"
  amber-ink: "#6B3606"
  copper: "#B4600F"
  copper-wash: "#F7E3CF"
  copper-ink: "#8A4708"
  coral: "#B3412E"
  line: "#C9D6CE"
  line-strong: "#6B8178"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(3rem, 5.8vw, 5.25rem)"
    fontWeight: 800
    lineHeight: 0.96
    letterSpacing: "-0.036em"
  headline:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(2rem, 4vw, 3rem)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  body-strong:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.4
  label:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.55
rounded:
  chip: "12px"
  well: "16px"
  paper: "16px"
  tile: "24px"
  card: "32px"
  stone: "40px"
  section: "44px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "7": "28px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
  "18": "72px"
  "24": "96px"
components:
  button-primary:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "48px"
  button-locked:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink-3}"
    rounded: "{rounded.pill}"
    height: "48px"
  button-end-call:
    backgroundColor: "{colors.coral}"
    textColor: "{colors.paper}"
    rounded: "18px"
    height: "52px"
  input:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.well}"
    padding: "0 18px"
    height: "56px"
  stone-done:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.stone}"
  stone-current:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.paper}"
    rounded: "{rounded.stone}"
  stone-waiting:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.stone}"
  card-clay:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "24px"
  card-paper:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.paper}"
    padding: "32px"
  card-stage:
    backgroundColor: "{colors.pine-deep}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.stone}"
    padding: "28px"
  pill-streak:
    backgroundColor: "{colors.amber-wash}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.pill}"
    height: "40px"
  pill-level:
    backgroundColor: "{colors.mint-wash}"
    textColor: "{colors.pine-ink}"
    rounded: "{rounded.pill}"
    height: "40px"
  tag-met:
    backgroundColor: "{colors.mint-wash}"
    textColor: "{colors.pine-ink}"
    rounded: "10px"
  tag-gap:
    backgroundColor: "{colors.copper-wash}"
    textColor: "{colors.copper-ink}"
    rounded: "10px"
---

# Design System: HireMentis

Reference for every agent and developer building UI here. Read it before you write any component, page or style. If something you need is not covered, ask the user before inventing it (see `docs/AGENTS.md`).

- **Product truth:** `PRODUCT.md` (users, positioning, constraints). **Landing page strategy:** `.impeccable/surfaces/src-app-page-tsx.md`.
- **Visual reference:** the design canvas, page "Sage Clay system", https://claude.ai/artifact/TKVa3UsiPA8CMevjcQayGA#page-system. Its boards are Foundations, Components, and Hero (The Board). The canvas is private, so ask the user for access.
- **Machine-readable extras:** shadows, motion, component snippets and rules are in `.impeccable/design.json`.
- **If this file and the canvas disagree, this file wins.** Update it whenever a design decision changes.

## Overview

**Creative North Star: "The Clay Board"**

HireMentis is a board you play your way across: the path from resume to interview is a groove pressed into soft sage clay, every step is a stone, and the AI interview is the last stone, a dark stage that stays locked until you have earned it. The system is light, calm and tactile. Depth is physical, made by one light source falling top-left, so things rise when you can act on them and sink when they are not ready yet.

**Material tells you what to do.** Every surface is one of five materials, chosen by what the element *is for*, never by taste:

| Material | Meaning | Use it for | Never use it for |
|---|---|---|---|
| **Raised clay** | You can act on this, or you have earned it | Secondary buttons, finished steps, earned badges, chips, nav pill, cards | Long text |
| **Pine clay** | The one next step | The primary button; the step the user is on now | More than one element per view |
| **Pressed-in** | Not yet, or waiting for your input | Text fields, tracks, upcoming and locked steps, unearned badges | Anything clickable now (except inputs) |
| **Paper** | Read this | Resumes, lessons, reports, transcripts, job posts, any text over three lines | Buttons, game elements |
| **Dark clay (stage)** | Showtime | The interview: call screen, call controls, interview gates | Anything not about the interview |

A state change is a material change. An upcoming stone is pressed-in, **rises** to raised when it unlocks, turns **pine** while it is current, and stays **raised with a check** when done.

**Key Characteristics:**
- One sage ground, with no white page and no dark theme; dark clay appears only for the interview.
- A single light source (highlight top-left, shadow bottom-right) on every clay surface.
- Exactly one pine element per view.
- Long reading always on white paper, never on clay.
- Colour carries meaning: amber is reward, copper is gap, coral is live. Colour is never decoration.
- Students first but never childish: the path is gamified, the interview is serious.

## Colors

A restrained sage family carrying one deep pine accent, plus three colours that each have exactly one job.

### Primary
- **Pine** (#0E6B56): the primary button and the current step. White text on it is 6.45:1. Also used for links and accents on light ground (5.4:1 on ground).
- **Pine Ink** (#0B4A3B): pine-coloured text on light and mint surfaces (8.5:1).
- **Stage Pine** (#12392F): the dark clay of the interview. **Key Pine** (#1D4D40) is for keys on it. **Stage Screen** (#0E2C24) is the video area inside it.
- **Mint** (#9FE6C8): an accent **on dark clay only**, such as the AI orb, a selected key, or the focus ring on dark. **Mint Wash** (#D3ECE0) is the background for "met", "good", tips and the level pill, with Pine Ink text (8.2:1).

### Secondary (meaning colours, one job each)
- **Reward Amber** (#F6C77F fill, #FBE9CF wash, #6B3606 ink): streaks, XP and earned badges only.
- **Gap Copper** (#B4600F fill, #F7E3CF wash, #8A4708 ink): skill gaps and error borders only. Copper Ink is 5.8:1 on ground.
- **Live Coral** (#B3412E): the live dot, recording, and End interview only. White text on it.

### Neutral
- **Sage Ground** (#E4ECE6): the page background.
- **Clay** (#EDF3EE): raised surfaces. **Deep Well** (#DCE6DF) is for rare deep wells and groove beds.
- **Paper** (#FFFFFF) is for reading surfaces. **Paper Margin** (#F6F9F7) is for side columns inside paper.
- **Ink** (#11241D, 14.4:1 on clay): headings and body. **Ink 2** (#3E534A, 7.3:1): supporting text. **Ink 3** (#52665E, 5.4:1): meta and captions. Ink 3 is the lightest grey allowed for text.
- **Line** (#C9D6CE): decorative dividers and bar tracks on paper. **Line Strong** (#6B8178, 3.5:1 on ground, 3.3:1 on Deep Well): input borders and any boundary that must meet 3:1.
- On pine, secondary text is **On-Pine Muted** (#D4F3E6, 5.5:1). On stage pine it is **On-Dark Muted** (#B6CBC2, 7.4:1), and primary text is **On Dark** (#EAF3EE).

### Named Rules
**The One Pine Rule.** Only one element per view (per section on long pages) is pine. Two primary actions means none.

**The One Job Rule.** Amber means reward, copper means gap, coral means live. Never use them for decoration or emphasis.

**Pairs to avoid.** Mint text on Pine is 4.49:1 (fails AA); use On-Pine Muted. Copper (the fill) as text on the ground is 3.77:1; text uses Copper Ink. Line Strong is for boundaries, never text.

**The No Purple Rule.** No purple, violet or AI-style gradient washes, anywhere. The only gradients allowed are the AI orb and progress fills, interpolated `in oklab`.

## Typography

**Display font:** Bricolage Grotesque (opsz axis, weights 600–800), with a system-ui fallback.
**Body font:** Onest (weights 400–700), with a system-ui fallback.
**Code font:** JetBrains Mono (500), used **only for code** in lessons, answers and transcripts.

**Character:** Bricolage is soft and slightly quirky at display sizes, like letters pressed into clay. Onest is warm, round-shouldered and clear at 13px. Together they read friendly but competent.

Load fonts with `next/font/google` (`display: "swap"`) and expose them as `--f-display`, `--f-body` and `--f-code`.

### Hierarchy
- **Display** (800, clamp(48px, 5.8vw, 84px), line height 0.96, tracking -0.036em): the hero headline only. At most two lines on desktop.
- **Headline** (700, clamp(32px, 4vw, 48px), 1.02, -0.03em): section and page titles. Use `text-wrap: balance`.
- **Title** (700, 22px, 1.2, -0.015em): card, stone and panel titles.
- **Body** (400, 16px, 1.6; 17–18px for marketing ledes): reading text, 52–75ch measure.
- **Body strong** (600, 15–17px): buttons, task names, labels on stones.
- **Label** (500–600, 13px): meta lines ("Done · +40 XP"), captions. Field labels use 14px (`.field-label`) for legibility. Sentence case.
- **Code** (500, 14px): code only.

### Named Rules
**The Look/Read Rule.** Bricolage is for things you *look at* (headings, scores, big numbers). Onest is for things you *read or press*. Never set body text or buttons in Bricolage, or headings in Onest.

**The No Eyebrow Rule.** Never put a small uppercase overline or kicker above a heading. The heading carries itself. (This replaces the old "overline" style, which is retired.)

**The Real Mono Rule.** Monospace is for code only. Step numbers, timers and stats use Onest with `font-variant-numeric: tabular-nums`, not mono.

Tracking: tight on display only, never below -0.04em, never on body. Minimum text size is 12px.

**Type tokens (code).** `globals.css` maps the ramp to Tailwind utilities; use these, never `text-[Npx]`: `text-label` 13, `text-meta` 14 (same as `text-sm`), `text-ui` 15, `text-body` 16, `text-strong` 17, `text-lede` 18, `text-heading` 20, `text-title` 22, `text-figure` 28 (big numbers, the code field). They set no line height, so text inherits the body's 1.6 unless a `leading-*` utility says otherwise. Headlines use the shared `HEADLINE` class string in `src/components/app/app-shell.tsx`.

## Layout

- **Containers:** the app's content width is 1280px max; marketing is 1200px, with the hero allowed up to 1440px. Side gutters are 24px, or 16px on phones.
- **Spacing:** a 4px base, using 4, 8, 12, 16, 20, 24, 28, 32, 48, 64, 72 and 96. Cards pad 24–32px. Clay needs room for its shadows: **at least 16px between raised elements and 24–28px between cards**, or the shadows collide. Leave more space above a heading than below it.
- **App shell (`AppShell`):** content up to 1280px, the app header on top (logo, section nav, streak/level, account), one `<main>`. No sticky 100vh sidebars.
- **Work + rail:** from 980px, app pages are two columns: the work on the left (reading text keeps its 52–75ch measure) and a 300–340px rail on the right for the overview and side actions (goal, roadmap stone, item or task facts, next/skip/report). Wide screens should never show a single narrow column with empty space beside it. On phones the rail follows the work, except where the rail holds the page's next step (the dashboard's roadmap stone comes before the profile).
- **Dashboard:** the greeting with the stats card beside it; then "now" (today, suggested interview, latest report) and the profile sheet on the left, the goal and roadmap stone in the rail.
- **Grids:** cards use `repeat(auto-fit, minmax(300px, 1fr))`. Equal icon-heading-text card rows are not a page structure; give each section its own composition.
- **Breakpoint:** one main layout break at **980px**. Below it, multi-column compositions stack, the board becomes a vertical list of stones, and the nav links collapse.
- **Must work at 360px** with no horizontal scroll.
- **Section numbers** ("01, 02…") only where the order is real information, such as the steps of the path. Never as decoration.

## Elevation & Depth

Depth is the whole language. Clay uses paired shadows (a dark one bottom-right, a white highlight top-left) on a background from the ground family. Paper uses one soft drop shadow. Dark clay uses its own dark shadows. Never declare elevation twice; the one exception is inputs (below).

### Shadow Vocabulary
- **Clay 1** (`6px 6px 14px rgba(74,104,90,.22), -6px -6px 14px rgba(255,255,255,.9), inset 1px 1px 2px rgba(255,255,255,.8)`): small raised things, such as buttons, chips, pills and the nav.
- **Clay 1 hover** (`9px 9px 18px rgba(74,104,90,.26), -7px -7px 16px rgba(255,255,255,.95), inset 1px 1px 2px rgba(255,255,255,.8)`): hover lift.
- **Clay 2** (`14px 14px 32px rgba(74,104,90,.25), -12px -12px 28px rgba(255,255,255,.9), inset 2px 2px 4px rgba(255,255,255,.8), inset -4px -4px 8px rgba(74,104,90,.08)`): stones, cards and large panels.
- **Pressed** (`inset 6px 6px 12px rgba(74,104,90,.18), inset -6px -6px 12px rgba(255,255,255,.85)`): inputs, tracks, waiting stones and segmented-control bases.
- **Pine** (`10px 10px 22px rgba(14,107,86,.35), -8px -8px 18px rgba(255,255,255,.9), inset 3px 3px 6px rgba(255,255,255,.3), inset -5px -5px 10px rgba(0,0,0,.2)`): the primary button and the current stone. **Pine pressed** (`inset 5px 5px 10px rgba(0,0,0,.3), inset -3px -3px 8px rgba(255,255,255,.15)`).
- **Dark** (`14px 14px 30px rgba(17,36,29,.35), inset 3px 3px 6px rgba(255,255,255,.12), inset -6px -6px 12px rgba(0,0,0,.25)`): stage panels. **Dark key** (`inset 2px 2px 4px rgba(255,255,255,.12), inset -3px -3px 6px rgba(0,0,0,.3)`): keys on dark clay.
- **Amber coin** (`6px 6px 12px rgba(150,100,40,.3), -5px -5px 10px rgba(255,255,255,.9), inset 3px 3px 6px rgba(255,255,255,.55), inset -4px -4px 8px rgba(150,90,20,.25)`): earned badges.
- **Paper** (`0 1px 0 rgba(17,36,29,.04), 0 18px 40px -18px rgba(17,36,29,.28)`): paper sheets.

### Named Rules
**The One Light Rule.** Highlights are always top-left and shadows always bottom-right. Never flip them, and never use a zero-offset coloured halo ("glow").

**The No Clay-in-Clay Rule.** Never put raised clay inside raised clay. Inside a clay card, use pressed or flat elements. A screen set into a dark device frame (call view, stage) is one object, not nesting. Paper may carry a raised verdict only as a sibling overlapping its edge, never as a child.

**The Honest Boundary Rule.** Inputs are the one place where a shadow and a border coexist. The pressed shadow is decoration; the 1px Line Strong border gives the 3:1 boundary.

## Shapes

Radius grows with size, so clay looks moulded rather than stamped. The rounded clay radii are part of the chosen world. Paper stays crisper than clay, so reading surfaces feel like sheets.

| Token | Value | Use |
|---|---|---|
| chip | 12px | chips, small tags (tags 10px) |
| well | 16px | icon wells, inputs, keys |
| paper | 16px | paper sheets (always less round than clay) |
| tile | 24px | task rows, mobile stones, video stage |
| card | 32px | clay cards, panels, tracks |
| stone | 40px | path stones, interview stage |
| section | 44px | full-width bands |
| pill | 999px | buttons, pills, segmented controls, nav |

There are no hard offset shadows and no one-sided coloured borders on rounded boxes. To mark a state, use a full border, a tint or a leading icon.

## Components

Build these in `src/components/ui/`, restyling shadcn/ui primitives to these tokens. Every interactive element needs a hit area of at least **44 × 44px** and a visible focus ring.

### Buttons
- **Primary:** pine clay, white text, pill, height 56px, padding 0 28px, Onest 700 17px. An optional trailing Hugeicons arrow (`ArrowRight02Icon`). Hover: lift. Active: pine pressed. Only one per view.
- **Secondary:** clay with Clay 1 and ink text, height 48px. Hover: Clay 1 hover. Active: Pressed.
- **Locked / disabled:** pressed-in on ground with Ink 3 text, still readable. Say *why* next to it ("3 tasks left").
- **Quiet link:** Pine Ink with an underline at a 3px offset and 1.5px thickness.
- **Icon well:** raised, 44–52px, radius 16. Needs an `aria-label`.
- **End interview:** coral, white text, radius 18, on dark clay only.

### Inputs / Fields
- **Text field:** a pressed well (ground with the Pressed shadow), a 1px Line Strong border, height 56px and radius 16. A visible label sits above it in Label style; placeholders are examples, never the label.
- **Error:** a 2px copper border plus a message below with an icon, in Copper Ink. Link it with `aria-describedby` and set `aria-invalid="true"`.
- **Segmented control:** a pressed pill track. The selected option is a raised pill. Use real radio inputs.
- **Skill chips:** raised chips with a remove button (`aria-label="Remove <skill>"`). "Add skill" is a dashed Line Strong outline chip.
- **Long text input** (pasting a job post): use a paper surface, not clay.

### Stones and the path (signature component)
One component for modules, tasks and gates: `state: 'done' | 'current' | 'waiting' | 'locked' | 'gate'`, plus a title, a meta line, and optional XP and progress.

| State | Material | Well | Meta example |
|---|---|---|---|
| done | Raised, Clay 2 | Pine well with a check | "Done · +40 XP" |
| current | **Pine** (only one) | Progress bar in white on a dark track | "You are here · 62%" |
| waiting | Pressed-in | Pressed well with the step number | "Up next" |
| locked | Pressed-in, Ink 2 | Pressed well with a lock | "Locked" |
| gate (interview) | Stage pine | Key pine well with a mint lock | "Opens after 3 more stones" |

- **Path:** stones sit in a pressed groove (Deep Well colour, wide, round caps). The route the user has walked is drawn solid pine. The route ahead is a dotted Line Strong line. Alternative routes are dashed and faint.
- **On the landing hero:** the path is one winding board seen from above (see the surface brief).
- **In the app:** the path is a horizontal track (Pressed, radius 44) or a vertical task list (Pressed, radius 32).
- **Semantics:** mark the current stone `aria-current="step"`. A decorative board needs one `role="img"` and an `aria-label` that reads out the whole path. Below 980px stones become full-width rows.

### Status chips
One component (`ItemStatusChip` / `TaskStatusChip` in `src/components/learning/status-chip.tsx`) for every item and task state, so a state looks and reads the same everywhere. Each pairs colour with an icon and a word and reads "Status: …".

| State | Look | Icon |
|---|---|---|
| Done | Mint Wash, Pine Ink | check |
| In progress (current) | Paper with a 2px pine ring (the One Pine variant, never solid pine) | play |
| Ready to start | Paper Margin with a Line Strong ring | arrow |
| To do | Deep Well, Ink 2 | empty circle |
| Locked | Deep Well, Ink 2 | lock |
| Skipped | Deep Well, Ink 3 | skip |

### Notices
- **Error / failed:** Copper Wash, 2px copper border, Copper Ink, alert icon (`role="alert"` when it appears after an action).
- **Heads-up** (credits used, "saving starts a new goal"): Paper Margin with a 1px Line Strong ring and Ink text. Never amber: amber is only for rewards.
- **Good / tip:** Mint Wash with Pine Ink.
- **Live regions:** mount the status element empty and write the message into it; a region inserted already holding its text is often not announced.

### Progress and rewards
- **Bar:** a pressed track (height 8–14) with a pine fill. Use `role="progressbar"` with its aria values.
- **Gap meter:** a bar with an Ink tick at the target level. The fill is copper only for a real gap, and the label says "gap".
- **Ring:** allowed only where it shows a real number, with a visible % label and `role="img"`. Never decorative.
- **Streak pill:** Amber Wash with Amber Ink and a flame icon, raised. **Level pill:** Mint Wash with Pine Ink.
- **Badge coin:** 56–64px. Earned uses Amber with the Amber coin shadow. Unearned is pressed with a lock. Always add a visible caption.
- **XP toast:** a Clay 2 row with `role="status"`, using the earn motion once.

### Cards / Containers
- **Clay card:** Clay background, Clay 2, radius 32, padding 24–32. For summaries and interactive groups.
- **Paper sheet:** Paper background with the Paper shadow, radius 16, padding 32–40, Line dividers. Multi-column reports divide with 1px Line rules, not nested cards.
- **Stage card:** Stage Pine with the Dark shadow, radius 40, padding 28, and a screen inset (Stage Screen, radius 24, inner shadow). For the interview only.

### Feedback (reports)
- Reports live on paper.
- A score tag always pairs a number with a word: "8.2 · strong" (met tag) or "5.5 · gap" (gap tag).
- "Try next time" goes in a Mint Wash block with a bold lead-in.
- Confidence rows show a label, a verdict word and a gap meter. These are **speech-only metrics (pace, filler words, pauses) until eye contact is decided.**

### Interview call
- **Frame:** a dark clay panel (radius 36) holding the stage screen.
- **People on screen:**
  - The AI interviewer is an approachable female character with natural facial proportions and a matte Sage Clay finish ([asset brief](assets/interviewer.md)).
  - A "listening" loop plays by default and crossfades (150 ms) to a "speaking" take while the interviewer talks. The loop uses generic mouth movement.
  - Under reduced motion, it shows a still with a "Speaking" / "Listening" label.
  - The user's camera is a small tile labelled "You".
- **Live caption:** a paper strip at the bottom of the screen.
- **Status chip:** a coral dot, then "Live · 12:48 · Round 2" with tabular numerals.
- **Controls:** `role="toolbar"` with dark keys (Key Pine, 52×52, radius 18). Toggles use `aria-pressed` and turn mint when on. **End interview** is the coral key, with text.

### Navigation
- **Marketing:** a floating raised pill nav (Clay 1), sticky at 16px. The bar is the only clay: everything inside it is flat, never raised clay on raised clay. It holds the logo, then links in Ink 2 600 15px (Ground wash on hover), then the call to action as a flat Mint Wash pill with Pine Ink ("Start free"), because the hero owns the pine button. Only link to sections that exist: until the sections after the hero are built, the signed-out links are "Free ATS check" (the public checker at `/ats-checker`; "ATS check" on phones) and "Sign in". **Signed in** (onboarded): the app sections Roadmap and Interviews beside the logo (from 980px), the streak and level pills flat on the right (streak from 640px, level from 1024px; status, not links), the Mint Wash "Go to dashboard" (or "Finish setting up" before onboarding is done), and the account avatar with a flat trigger.
- **Account menu (`AccountMenu`):** a raised round avatar (Google photo, else initials on Mint Wash) with a small chevron; inside a raised surface (the marketing nav) the trigger is flat and takes a Ground wash on hover (`flat`). It opens a **paper** popover under it: name and email, then Dashboard and Edit profile, then Sign out. It is a native `popover` of links (navigation, not an ARIA menu), placed with CSS anchor positioning. The avatar stays pressed while the menu is open. Used in the marketing nav and the app header.
- **App (`AppHeader` + `AppNav`):** a top bar on the ground: logo, then the sections (Dashboard, Roadmap, Interviews, Resume), then the **Resume** menu (a raised text pill with a chevron that opens a paper popover of links, like the account menu: New resume, Check ATS score, Open latest resume, All resumes; it stays in the top row at every width), then the streak and level pills (earned status, not a link; they read "Your progress: …") and the account avatar. The sections sit in one pressed groove (the input-well material, a lighter press). The current section is a small raised segment with `aria-current="page"`; the others are Ink 2 text that darkens on hover, with no lift and no background, so the nav never reads as a row of buttons. 40px segments in a 48px groove, matching `.btn-clay`'s height. Below 980px the groove takes its own row under the logo at full width, and the four segments share it: each is sized to its label plus an equal share of the spare width, because four equal quarters can't hold "Dashboard" at 320px (fits 320px without scrolling).

### Auth pages (sign-up, verify email, sign-in, reset password)
Built in `src/app/(auth)/`; shared pieces in `src/components/auth/`. Auth is an Operate surface: precise and quiet.
- **Frame (`AuthShell`):** the logo top-left, then a Headline title, a one-line intro, and the form **straight on the sage ground**. Never put the form in a clay card: the pine submit inside raised clay would be clay-in-clay.
- **Layout:** sign-up and verify get two columns from 980px (form ≤ 440px, then the path aside). Sign-in and reset are one centred column, max 440px. Below 980px the aside follows the form.
- **The path aside (`AuthPath`):** "What happens next": three stones (Create your account, Verify your email, Build your path) in a pressed groove, ending at a small locked stage ("Module interview"). Because the page's pine belongs to its submit button, **the current stone is raised clay with a 2px pine outline**, not solid pine. This is the One Pine variant for any view whose pine is already taken. The "Build your path" meta shows the role typed in the hero (`?role=`).
- **Order:** Google first as a full-width **secondary** clay button ("Continue with Google" / "Sign up with Google"), shown only when both Google keys are set. Then an "or with email" divider in Line, then the fields, then the full-width pine submit, then the switch link ("Already have an account? Sign in").
- **Fields:** visible labels; placeholders are examples. Password fields have a show/hide key (44px, `aria-pressed`) inside the well, and new passwords show the 12-character rule as a hint before any error.
- **Code entry:** one field, not six boxes. Use `inputMode="numeric"`, `autocomplete="one-time-code"`, 28px Onest 700, tabular numerals, 0.35em tracking, centred and with no placeholder. A pasted 6-digit code submits itself. Resend has a 30s cooldown shown as "send a new code in 24s". The countdown itself is **not** a live region (it would speak every second); a separate status says "You can send a new code now" once.
- **Messages:** form-level errors are a Copper Wash block with a 2px copper border, an alert icon and `role="alert"`. Confirmations ("Email verified. Sign in to…") are a Mint Wash block with `role="status"`. Field errors follow the Inputs rule. Every error names the fix ("Use at least 12 characters. You have 9.").
- **Pending:** the submit stays pine but turns pressed (`aria-busy`), with a spinning loader and a verb ("Creating your account…"). Plain disabled buttons go pressed-in on ground.
- **Redirects:** `next` is honoured only for same-origin paths (`safeNext`). The default after sign-in is `/dashboard`.

### Onboarding wizard
Built in `src/app/onboarding/`; shared pieces in `src/components/onboarding/`. An Operate surface, but the first one after sign-up, so it carries the brand's illustrations.
- **Frame:** focused and full screen, with no app navigation. The logo sits top-left and the step path top-right (`OnboardingProgress`): stones in a pressed groove, ending at a locked stage pill, "Your path". Done stones are raised with a pine check and link back. The current stone is raised with a 2px pine outline (the One Pine variant, because the submit button is the pine). Below 640px only the current stone shows its label.
- **Steps:** About you, then Your resume, then Review. `User.onboardingStep` counts finished steps. Opening a later step sends people back to the one they're on; going back is always allowed. The target role and the skill quiz join after Phase 3 and 4.
- **Step layout (`StepFrame`):** a Headline and a one-line intro, then the form on the ground (max 520px). From 980px the step's illustration sits in a right column; below that it is left out. Review is wide (880px) with the illustration beside the heading.
- **Choice cards** ("Which fits you best?"): radio cards are pressed when unselected, and raised with a pine outline and a check when selected.
- **Resume import:** one pressed well (radius 32) holds every state: idle (a drop target, with "Upload a resume" as the pine), uploading and reading (a looping illustration with a polite status line), done (moves on to review by itself after a beat), and failed (an illustration, a copper notice, then "Fill it in by hand" as the pine and "Try another file"). Every state offers typing by hand.
- **Review:** the profile is one **paper** sheet, because it is long text. Sections are split by Line rules, not cards. Actions on paper are flat pine-ink text buttons, never raised clay. Each entry is a summary line with Edit and Remove, and opens to its fields when new, edited or invalid. Dates use a month select plus a year field, not `type="month"`. Save sits in a sticky bar on the ground below the sheet.
- **Target role search box (`RoleCombobox`):** used on the landing hero and in About you. It is an editable ARIA combobox on a pressed well with a leading search icon. When empty, it opens a **paper** list of popular roles grouped under "Popular in tech" and "Other fields" (`src/modules/onboarding/roles.ts`). Typing filters the list, including other names for each role ("sde", "ml"). The last option, "Use "…" as my role", lets people keep any role. The highlighted option is Mint Wash **plus a 2px inset pine ring**, because the wash alone is 1.25:1 against paper and is the only sign of keyboard focus. A role picked from the list shows a pine check. The hint sits above the box so the list never covers it.
- **Step path links:** every step that can be opened is a link, wherever you are: finished steps (pine check) and the next step to do (raised, numbered, pressed number well). Steps beyond that are flat Ink 3 and read "(not yet)" to screen readers. A finished step you return to keeps its check while it is the current stone.
- **Editing later:** once onboarding is done, the same three steps edit the profile, and every stone is open. A "Back to dashboard" link sits beside the logo. About you offers "Save and continue" (pine, on to the resume step) and "Save and go to dashboard" (clay). The resume step becomes "Update from a newer resume", with "Skip to review" instead of "Fill it in by hand". A new upload opens Review filled from that resume ("Check your new resume"), which says that saving replaces the current profile. Review's "Save changes" returns to the dashboard.
- **Unsaved changes (`UnsavedChangesGuard`):** About you and Review ask before leaving with edits not yet saved. A same-site link (step stones, "Back to …", the logo) opens a modal paper `<dialog>`, "Leave without saving?". "Keep editing" is the focused pine, and "Leave without saving" is clay. Esc keeps editing. Reloading or closing the tab uses the browser's own prompt. Review opened with a new resume while editing counts as unsaved before any edit. Saving never asks.

### Dashboard profile summary
Until the path exists (Phase 3), the dashboard shows what onboarding saved, so people can see it is kept. In the right rail is a clay **Aiming for** card: the role is the card's heading (screen readers hear "Aiming for: …"; no label above it), a short line saying what it is, then flat label–value rows, then an edit link. Below it sits the **Your path** stone in dark stage clay. In the left column, under what to do now, the profile is one **paper** sheet that reads like a résumé, with sections split by Line rules. Each entry gets one summary line and its dates in Ink 3. Empty sections offer a flat "Add …" link to that section of Review. If every section is empty, the sheet shows the `empty-fill-by-hand` illustration with a single "Add to my profile" link. Before a roadmap exists the view has no pine button. Once one is active, the Today card's "Open this item" is the view's one pine.

### Error pages
`not-found.tsx`, `error.tsx` and `global-error.tsx` share `ErrorScene` (`src/components/app/error-scene.tsx`): the logo, then the headline, one or two calm sentences and the way back (pine "Go to my dashboard" or "Try again", plus a quiet link), with the state's illustration (`page-not-found`, `page-error`) on the right from 980px and small above the text on phones. The error page shows the server digest as an "Error reference", never the error message.

### Illustrations
- Generated clay illustrations and loops come from the briefs in `docs/assets/` (style rules in `docs/assets/README.md`). They are always decorative (`alt=""`); the text next to them carries the meaning.
- Use `<Illustration name="…" />` from `src/components/art/`. Each asset is listed in `manifest.ts` with `ready: false` until its file is in `public/illustrations/`. Until then it draws a geometric clay stand-in (stones in a groove), never a fake drawing.
- Animations are animated WebP inside `<picture>`, with a still poster for `prefers-reduced-motion`. Don't use GIF.
- When a new surface needs imagery, write or extend a brief in `docs/assets/` before building, so the asset team can work in parallel.

### Browser surfaces
Theme the parts the browser draws:
- `::selection` uses Mint Wash with Pine Ink.
- `caret-color` and `accent-color` are pine.
- Thin scrollbars use `scrollbar-color: var(--line-strong) transparent`.
- Link underlines sit at a 3px offset.
- Numbers in data use tabular numerals.

## Do's and Don'ts

### Do:
- **Do** choose material by state: raised to act, pine for the next step, pressed for not yet, paper to read, dark for the interview.
- **Do** pair every state colour with a word or icon ("Gap", a lock, a check). Never use colour alone (WCAG 1.4.1).
- **Do** use the focus ring `outline: 3px solid var(--pine); outline-offset: 3px`, or mint on dark clay.
- **Do** give every clay, paper and stage surface `border: 1px solid CanvasText` under `@media (forced-colors: active)`, because Forced Colors removes shadows.
- **Do** keep motion physical, using these:

  | Motion | Timing | What happens |
  |---|---|---|
  | press | 120ms ease-out | The shadow collapses into Pressed |
  | lift | 160ms ease-out | Clay 1 → Clay 1 hover, and the object rises 2px. Every raised clay control lifts on hover (`.btn`, `.clay-lift`); pressing sinks it 1px into Pressed. Only under `(hover: hover)`, so taps don't leave things lifted |
  | rise | 240ms cubic-bezier(.2,.8,.2,1) | Pressed → raised, when a stone unlocks; on the landing hero, done stones rise once on load, in path order |
  | earn | 320ms, once | Scale 1 → 1.06 → 1 |
  | panel enter | 200ms | Fade plus an 8px move |

  Other hovers: text links thicken their underline; flat actions on paper get a Mint Wash (pine) or Paper Tint (quiet) fill; pressed wells (inputs) darken their border to Ink 3; unselected choice cards half-rise toward raised. Nothing interactive is without a hover state.

  Under `prefers-reduced-motion: reduce`, replace every move with a 150ms fade. Content is always visible by default and never hidden while waiting for an animation.
- **Do** label demonstration data "Sample" wherever a visitor could take it for real.
- **Do** use real `<button>`, `<a href>`, `<input>` and `<label>` elements.

### Don't:
- **Don't** put eyebrow or overline labels above headings.
- **Don't** use monospace for anything but code.
- **Don't** put two pine elements in one view.
- **Don't** set text longer than three lines on clay; put it on paper.
- **Don't** use purple, violet, gradient text, glass or blur panels, zero-offset glows, or hard offset shadows.
- **Don't** use emoji or Unicode glyphs as icons. Use **Hugeicons** (free stroke-rounded set, `@hugeicons/core-free-icons`) through the `<Icon icon={…} />` wrapper in `src/components/ui/icon.tsx`: 20px by default (16 inline with small text, 24 for large wells) at a 1.8 stroke. Icons are decorative unless you give them an `aria-label`. Check an icon's name exists in `node_modules/@hugeicons/core-free-icons/dist/types/` before using it.
- **Don't** reuse patterns from rejected directions: frosted glass (Verdant Glass), segmented XP bars and hard shadows (Arcade Moss), corporate grey (Graphite Teal).
- **Don't** invent numbers, users, testimonials or logos. "Join thousands…" ships only once it is true. Before launch, say "Join professionals who…".
- **Don't** add a dark theme in v1.

## Voice (UI copy)

- Plain, direct second person: "You are here", "Locked · 3 tasks left", "Know exactly what to fix."
- Encouraging but honest. Feedback names the fix: "Name an idempotency key first, then the queue."
- Sentence case everywhere. The one exception is the approved hero tagline, which keeps its title case: **"Master Your Interview / Before It Happens"**.
- Hero lede before launch: "Your resume becomes a path. Finish it and you earn a live AI mock interview, with instant feedback, confidence analysis, and curated industry questions." The approved "Join thousands of professionals who switched…" line returns only when it is true.
- Buttons name their action ("Build my path", "Upload a resume", "End interview").

## Implementation notes (Next.js 16 + Tailwind v4)

- **What exists in code:** tokens, the Tailwind theme, browser surfaces and the shared material classes (`.btn .btn-pine`, `.btn-clay`, `.quiet-link`, `.field-input`, `.field-label`, `.clay-pill`) live in `src/app/globals.css`. Fonts load in `src/app/layout.tsx` as `--f-display` and `--f-body` (Tailwind: `font-display`, `font-sans`). The code font loads only where code renders, in `src/components/learning/markdown.tsx`, as `--f-code`. The logo is `src/components/brand/logo.tsx`, using the team's SVGs in `public/brand/`; it falls back to the square icon under 420px. The landing nav and hero are in `src/components/marketing/`; the hero board's layout lives in `hero.css`. **Don't use CSS Modules** (`*.module.css`): the Tailwind Turbopack rule in `next.config.ts` processes every `*.css` file as plain CSS, so module class names come out undefined. Write Tailwind utilities, or a plain stylesheet whose classes share a prefix (`hm-`). Icons come from Hugeicons through `src/components/ui/icon.tsx`.
- Put tokens in `src/app/globals.css` under `:root` using the names above (`--ground`, `--pine`, `--clay-1`, `--r-card` and so on). Map them in Tailwind's `@theme` block, for example `--color-pine: var(--pine)`, `--shadow-clay-2: var(--clay-2)` and `--radius-stone: 40px`. Prefer utilities over arbitrary values, and never hard-code hex values in components.
- Wrap the materials as primitives so the rules live in code: `<Clay variant="raised|pine|pressed|stage">`, `<Paper>` and `<Stone state>`. Components choose a material by state.
- Restyle shadcn/ui to these tokens. Never ship its default zinc look.
- Use `color-mix(in oklab, …)` for derived tints.
- Before writing CSS or HTML patterns, consult the `modern-web-guidance` skill (see `docs/AGENTS.md`).
- Read Next.js 16 docs in `node_modules/next/dist/docs/` before writing code.

## Assets needed from the design team

The designs use labelled placeholders until these arrive. Deliver SVG for anything vector, and AVIF/WebP at 1× and 2× for raster.

1. **Logo:** delivered (2026-12-03). The wordmark, an inverse version and the 40×40 nav icon are in `public/brand/`, and the favicon set is in `src/app/`.
2. **The AI interviewer:** clay-character video loops (listening and two speaking takes) with posters. See [assets/interviewer.md](assets/interviewer.md). The mint orb stays only in marketing art, such as the landing page's interview stage.
3. **App states** (dashboard, roadmap, learning, error pages): delivered 2026-12-09, see [assets/app-states.md](assets/app-states.md).
4. **Clay stones and icons:** a set of about 12 object icons for path stones and module wells (resume, skill map, target, path, interview, report, database, API, system design, behavioural, streak, lock), drawn in the clay style and lit top-left. Hugeicons stays the fallback.
4. **Badge coins:** earned and unearned faces for the first badge set (first module, 7-day streak, first interview, first report, level-ups).
5. **The landing hero board:** an optional rendered clay board (groove plus stones) at 1440×820, with transparent areas where live stones and the stage sit on top. Without it, the coded SVG board is the design.
6. **Social/OG image:** 1200×630, showing the board and the tagline.
7. **Empty-state spot illustrations:** no resume yet, no path yet, no reports yet. One clay object each, not scenes with people.
8. **Onboarding illustrations and loops:** delivered 2026-12-03 and in use, see `docs/assets/onboarding.md`. New requests go in `docs/assets/` as briefs.
