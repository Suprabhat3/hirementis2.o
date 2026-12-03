# Asset brief: onboarding

Images and animations for the onboarding wizard, the first screens after someone verifies their email. Read [README.md](README.md) first: it sets the style, colours and file formats every asset here follows.

**What onboarding is.** A full-screen, three-step wizard on the sage page: **1. About you** (name, location, student or working), **2. Your resume** (upload a PDF or Word file, or skip), **3. Review** (check what we read from the resume, or fill it in by hand). It ends with a short "your path is being built" moment.

**The story the images tell.** A resume is a sheet of white paper. Onboarding turns that paper into clay pieces on a board. The board, a groove with stones in it, is the product's main image: it already appears on the home page and sign-up pages.

**Where files go.** `public/illustrations/onboarding/` for items 1–8, and `public/illustrations/states/` for items 9–12, which are reused across the app.

**Priority.** Item 5 first (it fills the longest wait), then 4, 6, 7, 8, then the rest.

---

## Step pictures

Shown beside each step's heading, on the sage page. Still images. **2× canvas 640 × 480**, shown at up to 320 × 240.

### 1. `onboarding-step-basics`
- **Shows:** a raised clay name tag (rounded rectangle, blank grey bars where the name would be) leaning against a small clay map pin.
- **Pine:** the head of the map pin.
- **Feel:** "tell us about you": friendly, simple, two objects only.

### 2. `onboarding-step-import`
- **Shows:** a white paper resume sheet (grey text bars, a small blank square top-left where a photo might be, with no face) sliding halfway into a shallow raised clay tray.
- **Pine:** a small handle tab on the front of the tray.

### 3. `onboarding-step-review`
- **Shows:** a white paper sheet lying flat. Beside three of its rows sit small rounded clay pebbles, as if each line has been turned into a piece. The middle pebble is a pine stone with a white check pressed into it.
- **Pine:** that one check pebble.

---

## The resume drop area

Shown inside the upload box on step 2. The box is pressed into the page, so these sit on `#DCE6DF` (deep well) inside it; transparency handles this. **2× canvas 560 × 400**, shown at up to 280 × 200. Items 4–7 must share the **same tray, sheet, position and camera**, so they swap without a jump.

### 4. `import-idle` (animation, loop, 3 s)
- **Shows:** the same sheet and tray as item 2, the sheet floating a little above the tray.
- **Motion:** the sheet bobs gently up and down (about 2% of the canvas). Its shadow on the tray tightens as it nears and softens as it rises.
- **Poster:** the sheet at its highest point.

### 5. `import-reading` (animation, loop, 2.4 s): **most important**
- **Shown while:** we read the resume, which takes 10–40 seconds, so this loops many times and must stay pleasant.
- **Shows:** the sheet resting in the tray. A thin pine bar sweeps slowly from the top of the sheet to the bottom. As it passes each grey text bar, that bar lifts into a small raised clay pill. At the bottom the pills gently press back into flat bars, and the loop restarts.
- **Pine:** the sweeping bar only.
- **Poster:** the bar halfway down, top half of the rows lifted.

### 6. `import-done` (animation, one-shot, 1.2 s, holds last frame)
- **Shows:** the sheet settles fully into the tray, then a small pine stone with a white check rises out of the tray's front, next to the sheet.
- **Poster:** the final frame.

### 7. `import-failed` (still)
- **Shows:** the same sheet in the tray, but its text bars are faint and washed out, like a blurry photo of a page. A small copper chip sits on one corner.
- **Feel:** "we couldn't read this". Calm, not alarming. No X, no red.

---

## Finish moment

### 8. `onboarding-finish` (animation, one-shot, 2.5 s, holds last frame)
- **Shown:** large, when onboarding is done, above "Your path is being built". **2× canvas 1600 × 1000**, shown at up to 800 × 500.
- **Shows:** the board from above. A wide groove pressed into the sage table winds from bottom-left to top-right. Five rounded clay stones sit in it. At the far end, top-right, sits one darker stone in stage pine (`#12392F`) with a small mint lock on it: the interview, still locked.
- **Motion:** the first stone rises out of the groove and gets a pine check. A small amber coin pops up above it and settles. Then the next three stones rise slightly from pressed-in to raised, one after another, along the path. The stage stone stays still.
- **Pine:** the first stone's check. **Amber:** the coin. **Mint:** only the lock on the stage stone.
- **Poster:** the final frame.

---

## States reused across the app

**2× canvas 400 × 400**, shown at up to 200 × 200. One object each, no scenes.

### 9. `empty-fill-by-hand` (animation, loop, 3 s)
- **Shown:** on the review step when there is no resume and the person fills things in by hand. Later reused wherever "nothing here yet, add it yourself" applies.
- **Shows:** a blank white paper sheet with a chunky clay pencil resting diagonally across it.
- **Motion:** the pencil draws one short grey line, lifts, and the line fades so the loop repeats.
- **Pine:** the pencil's tip.
- **Poster:** the line half drawn.

### 10. `state-unavailable` (still)
- **Shown:** when a feature isn't switched on yet (e.g. resume reading).
- **Shows:** a clay plug resting beside its clay socket, unplugged, cable loosely curled.

### 11. `state-error` (still)
- **Shown:** when something failed and the person can try again.
- **Shows:** one rounded clay stone tipped over onto its side next to a short groove, with a small copper chip on its edge.

### 12. `loading-stones` (animation, loop, 2 s)
- **Shown:** small, wherever we wait a few seconds (saving the profile, building a path). **2× canvas 400 × 200**, shown at up to 200 × 100.
- **Shows:** three small clay stones in a short pressed groove.
- **Motion:** they rise and settle one after another, left to right, like a slow wave.
- **Poster:** the middle stone raised.

---

## Checklist

| # | File(s) | Folder | Type |
|---|---|---|---|
| 1 | `onboarding-step-basics.webp`, `@2x` | onboarding | still |
| 2 | `onboarding-step-import.webp`, `@2x` | onboarding | still |
| 3 | `onboarding-step-review.webp`, `@2x` | onboarding | still |
| 4 | `import-idle.webp`, `import-idle-poster.webp` | onboarding | loop |
| 5 | `import-reading.webp`, `import-reading-poster.webp` | onboarding | loop |
| 6 | `import-done.webp`, `import-done-poster.webp` | onboarding | one-shot |
| 7 | `import-failed.webp`, `@2x` | onboarding | still |
| 8 | `onboarding-finish.webp`, `onboarding-finish-poster.webp` | onboarding | one-shot |
| 9 | `empty-fill-by-hand.webp`, `empty-fill-by-hand-poster.webp` | states | loop |
| 10 | `state-unavailable.webp`, `@2x` | states | still |
| 11 | `state-error.webp`, `@2x` | states | still |
| 12 | `loading-stones.webp`, `loading-stones-poster.webp` | states | loop |

Animations are delivered at 2× only (one file plus its poster). If you deliver MP4 instead of animated WebP, use the same names with `.mp4`.
