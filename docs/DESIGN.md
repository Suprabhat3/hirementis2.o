# HireMentis Design System — "Sage Clay"

Reference for every agent and developer building UI in this codebase. Read this before you write any component, page or style. If something you need is not covered here, ask the user before inventing it (see `docs/agent.md`).

- Visual source of truth: the design canvas, page "Sage Clay system" — https://claude.ai/artifact/TKVa3UsiPA8CMevjcQayGA#page-system (boards: Foundations, Components, Landing page). The canvas is private; ask the user for access if it does not open.
- This document wins over the canvas if the two disagree. Update this file when a design decision changes.

---

## 1. The one idea

**Material tells you what to do.** Every surface in the product is made of one of five materials, and the material is chosen by what the element *is for*, never by taste:

| Material | Meaning | Use it for | Never use it for |
|---|---|---|---|
| **Raised clay** | You can act on this, or you have earned it | Cards, secondary buttons, finished steps, earned badges, chips, nav pill | Long text, reading content |
| **Pine clay** | The one next step | The primary button, the step/task the user is on right now | More than one element per view |
| **Pressed-in** | Not yet / waiting for you | Text fields, tracks (progress, segmented controls), upcoming and locked steps, unearned badges | Anything clickable right now (except inputs) |
| **Paper** | Read this | Resumes, lessons, reports, transcripts, job descriptions, any text over three lines | Buttons, game elements |
| **Dark clay** | Showtime | The interview: call screen, call controls, interview gates/locks, the interview section of marketing pages | Anything not about the interview |

A state change is always a material change: an upcoming step is pressed-in, it **rises** to raised when it unlocks, becomes **pine** while current, and stays **raised with a check** when done.

---

## 2. Rules (non-negotiable)

1. **One pine element per view** (per screen section on long pages). Two primary actions means none.
2. **Text over three lines lives on paper**, not clay.
3. **Never nest raised clay inside raised clay.** Inside a clay card, use pressed-in or flat elements.
4. **Every state is material + word or icon, never colour alone** (WCAG 1.4.1). A gap is copper *and* says "gap".
5. **One light source.** Clay shadows always fall bottom-right; highlights are top-left. Never flip them.
6. **No purple, no violet, no AI-style gradient washes, no emoji as icons** (from `docs/agent.md`).
7. **Amber means reward only** (XP, streaks, badges). **Copper means skill gap only.** **Coral means live / recording / end call only.**
8. Respect `prefers-reduced-motion` and Forced Colors Mode (see §9).

---

## 3. Colour tokens

Define these once as CSS custom properties (global stylesheet, `:root`) and expose them to Tailwind v4 via `@theme` (see §11). Do not hard-code hex values in components.

### Ground & surfaces
| Token | Hex | Role |
|---|---|---|
| `--ground` | `#E4ECE6` | Page background |
| `--raised` | `#EDF3EE` | Raised clay surface |
| `--sunken` | `#DCE6DF` | Deep wells (rare) |
| `--paper` | `#FFFFFF` | Paper surfaces |
| `--paper-tint` | `#F6F9F7` | Side columns inside paper (e.g. skill margin on resume) |

### Ink (text)
| Token | Hex | Contrast on `--raised` | Role |
|---|---|---|---|
| `--ink` | `#11241D` | 14.4 : 1 | Headings, body |
| `--ink-2` | `#3E534A` | 7.3 : 1 | Supporting text |
| `--ink-3` | `#52665E` | 5.4 : 1 | Meta, labels, captions (smallest allowed grey) |

### Brand
| Token | Hex | Role |
|---|---|---|
| `--pine` | `#0E6B56` | Primary. White text on it = 6.45 : 1. Also links/accents on light (5.4 : 1 on ground) |
| `--pine-ink` | `#0B4A3B` | Pine-coloured text on light/mint surfaces (8.5 : 1) |
| `--pine-deep` | `#12392F` | Dark clay surface (interview) |
| `--pine-key` | `#1D4D40` | Keys/buttons on dark clay |
| `--mint` | `#9FE6C8` | Accent **on dark surfaces only**; selected key on dark |
| `--mint-wash` | `#D3ECE0` | "Met / good" backgrounds, tips, level pill (text `--pine-ink`, 8.2 : 1) |
| `--on-pine-muted` | `#D4F3E6` | Secondary text on pine (5.5 : 1) |
| `--on-dark-muted` | `#B6CBC2` | Secondary text on `--pine-deep` (7.4 : 1) |

### Meaning
| Token | Hex | Role |
|---|---|---|
| `--amber` | `#F6C77F` | Reward fill (badge coins, XP toast icon) |
| `--amber-wash` | `#FBE9CF` | Reward pill background (streak) |
| `--amber-ink` | `#6B3606` | Text on amber surfaces (8.2 : 1 on wash) |
| `--copper` | `#B4600F` | Gap fill (bars, error borders) |
| `--copper-wash` | `#F7E3CF` | Gap chip / highlight background |
| `--copper-ink` | `#8A4708` | Gap text (5.8 : 1 on ground) |
| `--coral` | `#B3412E` | Live dot, recording, End call button (white text) |

### Lines
| Token | Hex | Role |
|---|---|---|
| `--line` | `#C9D6CE` | Decorative dividers, bar tracks on paper |
| `--line-strong` | `#7C9188` | Input borders and any boundary that must meet 3 : 1 |

Dark mode: **not in v1.** The product is light, with dark clay used only for the interview. Do not invent a dark theme; ask first.

---

## 4. Elevation (clay shadows)

These are the only shadows allowed. Store them as tokens.

```css
--clay-1:        6px 6px 14px rgba(74,104,90,.22), -6px -6px 14px rgba(255,255,255,.9), inset 1px 1px 2px rgba(255,255,255,.8);
--clay-1-hover:  9px 9px 18px rgba(74,104,90,.26), -7px -7px 16px rgba(255,255,255,.95), inset 1px 1px 2px rgba(255,255,255,.8);
--clay-2:        14px 14px 32px rgba(74,104,90,.25), -12px -12px 28px rgba(255,255,255,.9), inset 2px 2px 4px rgba(255,255,255,.8), inset -4px -4px 8px rgba(74,104,90,.08);
--clay-press:    inset 6px 6px 12px rgba(74,104,90,.18), inset -6px -6px 12px rgba(255,255,255,.85);
--clay-pine:     10px 10px 22px rgba(14,107,86,.35), -8px -8px 18px rgba(255,255,255,.9), inset 3px 3px 6px rgba(255,255,255,.3), inset -5px -5px 10px rgba(0,0,0,.2);
--clay-pine-press: inset 5px 5px 10px rgba(0,0,0,.3), inset -3px -3px 8px rgba(255,255,255,.15);
--clay-dark:     14px 14px 30px rgba(17,36,29,.35), inset 3px 3px 6px rgba(255,255,255,.12), inset -6px -6px 12px rgba(0,0,0,.25);
--clay-dark-key: inset 2px 2px 4px rgba(255,255,255,.12), inset -3px -3px 6px rgba(0,0,0,.3);
--clay-coin-amber: 6px 6px 12px rgba(150,100,40,.3), -5px -5px 10px rgba(255,255,255,.9), inset 3px 3px 6px rgba(255,255,255,.55), inset -4px -4px 8px rgba(150,90,20,.25);
--paper-shadow:  0 1px 0 rgba(17,36,29,.04), 0 18px 40px -18px rgba(17,36,29,.28);
```

| Token | Use |
|---|---|
| `--clay-1` | Small raised things: buttons, chips, pills, tiles, nav |
| `--clay-2` | Cards and large raised panels |
| `--clay-press` | Pressed-in: inputs, tracks, upcoming steps, segmented control base |
| `--clay-pine` / `--clay-pine-press` | Primary button / current step; pressed state |
| `--clay-dark` / `--clay-dark-key` | Dark clay panels / keys on dark clay |
| `--paper-shadow` | Paper sheets |

Clay surfaces need a background that matches the ground family (`--raised` or `--ground`); the white highlight shadow only works on light ground. On dark clay use only the `-dark` tokens.

---

## 5. Typography

Fonts (load with `next/font/google`, `display: swap`):
- **Bricolage Grotesque** (`opsz`, weights 500–800) — display: anything you *look at* (headings, big numbers, scores).
- **Inter** (400–700) — body: anything you *read* (text, labels, buttons, inputs).
- **JetBrains Mono** (500–600) — small technical labels only: step numbers ("01"), timers, token names. Never for body.

Tokens: `--f-display`, `--f-body`, `--f-mono`.

| Style | Font | Size / line height | Weight | Tracking |
|---|---|---|---|---|
| Display | Bricolage | 72–80px / 0.95 | 800 | -0.045em |
| H1 | Bricolage | 48px / 1.0 | 700 | -0.035em |
| H2 | Bricolage | 32px / 1.15 | 700 | -0.025em |
| H3 | Bricolage | 24px / 1.2 | 700 | -0.015em |
| Title | Inter | 17px / 1.4 | 600 | 0 |
| Body | Inter | 16px / 1.6 (15px in dense app UI) | 400 | 0 |
| Small | Inter | 13–14px / 1.5 | 400–600 | 0 |
| Overline | Inter | 12px / 1.4, uppercase | 700 | 0.08–0.1em, colour `--pine` or `--ink-3` |
| Mono label | JetBrains Mono | 12–13px | 500–600 | 0 |

Rules: tight tracking on display only, never on body. Minimum text size 12px. On mobile, Display drops to ~52px and H1 to ~36px.

---

## 6. Shape, spacing, layout

**Radius grows with size** so clay looks moulded, not stamped:

| Token | Value | Use |
|---|---|---|
| `--r-chip` | 12px | Chips, small tags |
| `--r-well` | 16px | Icon wells, inputs, keys |
| `--r-tile` | 24px | Tiles, task rows, steps |
| `--r-card` | 32px | Cards, panels |
| `--r-section` | 44px | Full-width bands (marketing) |
| `--r-paper` | 16px | Paper sheets (always smaller than clay) |
| pill | 999px | Buttons, pills, segmented controls |

**Spacing:** 4px base — 4, 8, 12, 16, 20, 24, 28, 32, 48, 64, 96. Cards pad 24–32px. Clay needs breathing room for its shadows: **minimum 16px gap between raised elements, 24–28px between cards**, or the shadows collide.

**Layout:**
- App max content width 1280px; marketing 1200px; 24px side gutter (16px on phones).
- Side menu + content: flex-wrap row, content `flex: 999 1 560px; min-width: 0`, so the menu stacks on phones. No sticky/100vh sidebars.
- Grids: `repeat(auto-fit, minmax(300px, 1fr))` for cards.
- Must work at 360px width with no horizontal scroll.

---

## 7. Iconography & imagery

- **Lucide** icons (`lucide-react`), 2px stroke, rounded caps/joins. Sizes 16 / 20 / 24.
- Icons that stand for an object sit in a 44–52px **icon well** (`--r-well`, raised or pine depending on state).
- Icon-only buttons need `aria-label`; decorative icons `aria-hidden="true"`.
- Custom illustrations/3D clay assets will be produced later during implementation. Until then use labelled placeholders — never stock photos, never emoji.
- The AI interviewer is represented as a **mint orb** (radial gradient `in oklab`, light top-left), not a human face.

---

## 8. Components

Build these in `src/components/ui/` (shadcn/ui primitives restyled to these tokens). Every interactive element: min hit area **44 × 44px**, visible focus ring.

### Buttons
| Variant | Material | States |
|---|---|---|
| Primary | Pine clay, white text, pill, h 52–58 | hover: lift (stronger shadow); active: `--clay-pine-press`; disabled → becomes "Locked" pressed variant |
| Secondary | Raised `--raised`, `--ink` text | hover `--clay-1-hover`; active `--clay-press` |
| Locked / disabled | Pressed-in on `--ground`, `--ink-3` text, still readable | not focusable if truly unavailable; say *why* nearby ("3 tasks left") |
| Quiet link | Text, `--pine-ink`, underline on hover | — |
| Icon well | Raised 52×52, `--r-well` | as secondary |
| Danger (call only) | Coral, white text, on dark clay | — |

### Inputs
- Text field: pressed well (`--ground` + `--clay-press`) **plus a real 1px `--line-strong` border** (the shadow is decoration; the border gives 3 : 1). h 50–52, `--r-well`.
- Error: 2px `--copper` border + message below with icon, text `--copper-ink`, linked via `aria-describedby`, `aria-invalid="true"`.
- Segmented control: pressed pill track; selected option is a raised pill. Use radio semantics (`role="radiogroup"` / `role="radio"` + `aria-checked`) or real radio inputs.
- Skill chips: raised chip with remove button (`aria-label="Remove <skill>"`); "+ Add skill" is a dashed `--line-strong` outline chip.
- Large text input (job description paste): paper surface, not clay.

### Journey step (core component)
One component used for **modules, tasks and interview gates**. Props: `state: 'done' | 'current' | 'upcoming' | 'locked' | 'gate'`, title, meta, optional XP, optional progress.

| State | Material | Icon well | Meta text example |
|---|---|---|---|
| done | Raised | Pine well with check | "Done · +40 XP" / "Done · 8.1" |
| current | **Pine** (only one) | White progress ring | "You are here · 62%" |
| upcoming | Pressed-in | Pressed well with number (mono) | "Up next" |
| locked | Pressed-in, `--ink-2` | Pressed well with lock | "Locked" |
| gate (interview) | Pressed-in row, **dark key** well (`--pine-deep` + mint lock) | — | "Unlocks after 3 more tasks" |

Steps sit inside a pressed track (`--clay-press`, radius 28–34) so they read as stones on a path. Current step's CTA ("Continue") is a white pill inside the pine tile. Use `aria-current="step"` on the current one.

### Progress
- **Ring**: conic-gradient pine on `#D2DDD6`, raised outer, pressed inner disc with Bricolage % label. Provide `role="img"` + `aria-label`.
- **Bar**: pressed track (h 10–14) with pine fill (inset highlight). `role="progressbar"` + aria values.
- **Gap bar** (you vs role): bar + an `--ink` vertical tick at the target level; caption explains the tick. Below-target fill turns copper only if it is a real gap, and the label says "gap".
- **XP segmented bar** is not used in Sage Clay (that was a rejected direction).

### Rewards
- Streak pill: `--amber-wash` bg, `--amber-ink` text, flame icon, raised.
- Level/XP pill: `--mint-wash` bg, `--pine-ink` text, raised.
- Badge coin: 56–64px circle. Earned = coloured clay coin (`--amber` with `--clay-coin-amber`, or mint). Unearned = pressed-in coin with lock, `--ink-3`. Always a visible caption.
- XP toast: raised `--clay-2` row with amber "+" well; `role="status"`. Animation: "earn" pop (see §9), once.

### Cards
- **Clay card**: `--raised`, `--clay-2`, `--r-card`, padding 24–32. For dashboards, summaries, interactive groups.
- **Paper sheet**: `--paper`, `--paper-shadow`, `--r-paper`. For resume, lesson, report, transcript, JD. Dividers `--line`.
- **Dark clay card**: `--pine-deep`, `--clay-dark`. Interview only. Text `#EAF3EE` / `--on-dark-muted`; accents `--mint`.

### Feedback (reports)
- Lives on paper.
- Score chip always pairs number + word: `8.2 · strong` (mint-wash / pine-ink), `5.5 · gap` (copper-wash / copper-ink).
- "Try next time" tip: `--mint-wash` block, `--pine-ink`, bold lead-in. (No coloured left-border cards.)
- Confidence analysis rows: label + word verdict + bar.

### Interview call UI
- Call frame: dark clay panel (radius 36) containing the video stage (`#0E2C24`, radius 24).
- AI interviewer: mint orb centred; user camera as a small tile top-right (labelled "You").
- Live caption: **paper** strip at the bottom of the stage.
- Status chip: coral dot + mono timer + round name.
- Control bar (`role="toolbar"`): dark keys (`--pine-key` + `--clay-dark-key`, 52×52, radius 18) for mic, camera; captions toggle uses `aria-pressed` and becomes mint when on; **End interview** is the coral key with text.

### Navigation
- App: top bar or side menu on `--ground`; active item is a raised pill (or `--ink` filled pill for maximum clarity); others plain text `--ink-2`. `aria-current="page"`.
- Marketing: floating raised pill nav. Its CTA is **secondary** (raised), because the hero owns the pine button.

---

## 9. Motion

Motion is physical — things sink, rise and pop like clay.

| Name | Duration / easing | What moves |
|---|---|---|
| press | 120ms ease-out | outer shadow collapses into `--clay-press` (no translate) |
| hover lift | 160ms ease-out | `--clay-1` → `--clay-1-hover` |
| rise (unlock) | 240ms cubic-bezier(.2,.8,.2,1) | pressed → raised when a step unlocks |
| earn | 320ms | scale 1 → 1.06 → 1, **once**. Never loop rewards |
| panel enter | 200ms | fade + 8px translate |

`@media (prefers-reduced-motion: reduce)`: replace every move with a 150ms opacity fade. Use Framer Motion with `useReducedMotion`.

### Accessibility essentials
- Text contrast ≥ 4.5 : 1 (all tokens above pass on their intended surfaces); UI boundaries ≥ 3 : 1 — that is why inputs keep `--line-strong` borders.
- Focus ring: `outline: 3px solid var(--pine); outline-offset: 3px` on every focusable element (on dark clay use `--mint`).
- Forced Colors Mode removes shadows, so every clay/paper surface must get `border: 1px solid CanvasText` under `@media (forced-colors: active)`. Do not use `forced-color-adjust: none` for looks.
- Use real `<button>`, `<a href>`, `<input>` + `<label>`; never click handlers on divs.
- Status and progress always have text equivalents (`aria-label`, visible words).

---

## 10. Voice (UI copy)

- Plain, direct, second person: "You are here", "Locked · 3 tasks left", "Know exactly what to fix."
- Encouraging but honest; feedback names the fix, not just the problem ("Name an idempotency key first, then the queue.").
- Sentence case everywhere except overlines.
- No invented statistics or testimonials. Unknown numbers in copy use placeholders like `[X]%` until real.
- Approved hero tagline:
  > **Master Your Interview / Before It Happens**
  > Join thousands of professionals who switched to AI-driven preparation. Get instant feedback, confidence analysis, and curated industry questions.
  (Only ship "thousands" once it is true; pre-launch use "Join professionals who…".)

---

## 11. Implementation notes (Next.js + Tailwind v4)

- Put tokens in `src/app/globals.css` under `:root`, then map them in Tailwind v4's `@theme` block so utilities exist, e.g. `--color-pine: var(--pine)`, `--color-ground: var(--ground)`, `--shadow-clay-1: var(--clay-1)`, `--radius-card: 32px`, `--font-display: …`. Prefer utilities like `bg-raised shadow-clay-2 rounded-card` over arbitrary values.
- Wrap materials as small primitives so the rules are enforced in code: `<Clay variant="raised|pine|pressed|dark">`, `<Paper>`. Components choose a material by **state**, not by styling ad hoc.
- shadcn/ui components are the base; restyle them to these tokens. Do not ship shadcn's default zinc look.
- Use `color-mix(in oklab, …)` for any derived tint, and `in oklab` for gradients (only the orb and progress rings use gradients).
- Fonts via `next/font/google`; expose as CSS variables `--f-display`, `--f-body`, `--f-mono`.
- Before writing CSS/HTML patterns, consult the `modern-web-guidance` skill (per `docs/agent.md`).

---

## 12. Reference layouts (for later — do not build yet)

These are agreed directions captured on the canvas; build them only when the user asks.

**Module screen** (canvas board "B2 · Sage Clay"): back pill + streak/XP pills; module hero card (progress ring + overline + H1 + description); task list of journey steps; side column with dark "Module interview" gate card (progress to unlock), badges card, and the single pine action.

**Landing page** (canvas board "3 · Landing page") — a journey, not a template. The page is one track:
1. Floating clay nav (secondary CTA).
2. Hero: tagline + pine CTA; visual = the interview call in dark clay with three raised satellites matching the three promises (instant feedback, confidence, curated questions).
3. Journey rail: five stops in a pressed track (01 Profile, 02 Target, 03 Path, 04 Interview [dark], 05 Report ↺), acting as the page's table of contents.
4. Stop sections, each with a numbered stone + pressed groove in a left gutter, each with a *different* composition:
   - 01 Profile: typed input well → transform knob → paper resume with skill-level margin.
   - 02 Target: segmented "Pick a role / Paste a job post"; paper job post with mint (met) / copper (gap) highlights → clay verdict "3 of 5 requirements met".
   - 03 Path: stones in a pressed track rising to raised; tasks inside the current module; streak + XP pills.
   - 04 Interview: the only dark band; paper transcript showing a follow-up built from the answer; rounds as dark keys.
   - 05 Report: paper with three columns mapping 1:1 to the hero promises; "Profile updated" pill and loop back to stop 03.
5. Close: "Your interview has a date. Your rehearsal can be today." with interview date + role inputs and the pine CTA.

**Open decisions** (ask the user before building):
- "Eye contact" in confidence analysis needs video analysis, which is not in the implementation plan; alternative is speech-only metrics (pace, filler words, pauses).
- The "countdown plan from interview date" feature in the landing close is not in the implementation plan yet.

---

## 13. Rejected directions (do not reuse)

- Verdant Glass (dark glassmorphism), Arcade Moss (neo-brutalist gamified dark), Graphite Teal (corporate grey) — explored and set aside. Do not mix their patterns (segmented XP bars, hard offset shadows, frosted glass panels) into Sage Clay.
