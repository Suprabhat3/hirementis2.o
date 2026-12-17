# HireMentis asset briefs

Instructions for the agent or designer who makes HireMentis images and animations. Each brief in this folder lists the files one part of the product needs. This page holds the rules every asset follows. Read it first, then the brief.

| Brief | Status |
|---|---|
| [onboarding.md](onboarding.md) | Delivered 2026-12-03 · [Generation prompts](onboarding-prompts.md) |
| [entry.md](entry.md) | Delivered 2026-12-03 |
| [interviewer.md](interviewer.md) | Requested 2026-12-05 (Phase 7 interview room) |
| [report.md](report.md) | Requested 2026-12-07 (Phase 8 feedback report) |
| [app-states.md](app-states.md) | Delivered 2026-12-09 (dashboard, roadmap, error pages) |
| [resume.md](resume.md) | Delivered 2026-12-17 (resume builder) |

## The look: Sage Clay

HireMentis looks like soft, matte modelling clay on a calm sage-green table. Every object is moulded, never machined: thick rounded edges, slightly uneven surfaces, no sharp corners. The full design system is in [docs/DESIGN.md](../DESIGN.md); this is the part that matters for images.

**Material.** Matte clay with a soft, chalky finish. A very faint hand-made texture is welcome. No gloss, no plastic shine, no metal, no glass, no reflections.

**Light.** One soft key light from the **top-left**. Highlights sit on top-left edges; shadows fall to the **bottom-right**. Every asset in a set uses the same light. Never light from below or from the right.

**Camera.** A three-quarter view from above, about 30° down, slightly orthographic (little perspective). The same angle for every asset, so they sit together on one page.

**Shadow.** A soft contact shadow under each object, falling bottom-right, tinted green-grey (about `rgba(74, 104, 90, 0.25)`), never black.

**Background.** Transparent. If your tool can't export transparency, use exactly `#E4ECE6` (the page colour) edge to edge, with no vignette or gradient.

### Colours

Use only these. Most of every image should be the sage and paper neutrals; colour is an accent with a meaning.

| Name | Hex | Use in images |
|---|---|---|
| Sage ground | `#E4ECE6` | The table, the background |
| Clay | `#EDF3EE` | Most raised objects (trays, stones, tags) |
| Deep well | `#DCE6DF` | Grooves, hollows, pressed-in areas |
| Paper | `#FFFFFF` | Resume sheets and documents |
| Line | `#C9D6CE` | Text lines on paper (drawn as rounded grey bars) |
| Ink | `#11241D` | Rare dark details only |
| Pine | `#0E6B56` | **The one** important element in the image (a check, a handle). At most one pine object per image. |
| Stage pine | `#12392F` | Only the interview "stage" stone |
| Mint | `#9FE6C8` | Only on stage pine (e.g. its lock) |
| Amber | `#F6C77F` | Only rewards: XP coins, badges |
| Copper | `#B4600F` | Only "something went wrong" marks, small |

### Never

- No people, faces, hands or characters.
- No readable text, letters, numbers or logos. Lines of text on paper are abstract rounded grey bars.
- No purple, violet, blue or neon colours. No colour gradients, glows, lens flares, sparkles or confetti.
- No red X marks or alarming symbols. Errors are calm: a small copper mark at most.
- No photo-realism and no flat vector style. It should look like a real photo of clay models, simplified.

## File formats

**Still images.** WebP with transparency, at two sizes: `name.webp` (1×) and `name@2x.webp` (2×). Each brief gives the 2× canvas size; 1× is half. Keep the subject inside the canvas with about 8% empty margin so shadows aren't cut off.

**Animations.** Please don't use GIF: it can't do soft transparency, so edges get jagged light halos on the sage page, and files are 3–5× larger. Instead:

- **Animated WebP with transparency** (preferred), 24 fps, at the 2× size, under 600 KB. Loops must join seamlessly (the last frame flows into the first). One-shot animations play once and hold their last frame.
- If your tool can only make video: **MP4 (H.264)** with the background baked to exactly `#E4ECE6`, plus the same frame rate and length.
- For every animation, also deliver a **poster**: one still frame as `name-poster.webp` (2× size). It is shown to people who turn off motion, and while the animation loads, so it must make sense on its own.

Motion stays physical and calm, like clay being nudged: slow eases, small distances (a few pixels to a few percent of the canvas), no bouncing or spinning.

## Delivery

- Name files exactly as each brief lists them, in lowercase with hyphens.
- Put them in the folder the brief names, under `public/`.
- When a set is ready, update its row in the table above. Assets can arrive one at a time. The app shows a coded stand-in until an asset is switched on: set its `ready` to `true` in `src/components/art/manifest.ts`, or tell Claude which files arrived.
