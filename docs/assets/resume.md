# Asset brief: resume builder

Read [README.md](README.md) first for the Sage Clay look, colours, file formats and delivery rules. These assets sit on the resume list page (`/resumes`) and in the resume editor (`/resumes/[id]`), on the sage page and on white paper panels.

Folder: `public/illustrations/resume/`

The resume builder is a quiet work tool. The art shows paper being shaped and checked, calmly. There are no people, faces, hands, text or numbers, and nothing that reads as a score, a grade or a warning.

## Files

### 1. `resume-empty`: still
- **Where:** the empty `/resumes` page, beside "Make your first resume from your profile".
- **Size:** 400 × 400 (2×), shown at 200 × 200.
- **Scene:** a small, slightly fanned stack of three white paper sheets lying on a low clay tray. The top sheet carries abstract grey line-bars: one short, thicker bar near the top (where a name would sit), then a few groups of thinner bars. One **pine** clay pen rests diagonally across the bottom-right corner of the top sheet, as the single accent.

### 2. `resume-tailor`: animated loop
- **Where:** in the "Tailor for a job" dialog, while the job description is read and the copy is tailored (about 20–60 seconds).
- **Size:** 560 × 400 (2×), shown at 280 × 200.
- **Scene:** a white paper sheet on the left and a smaller rounded clay card on the right (the job post, a raised clay tile with three short line-bars pressed into it). A soft clay thread joins the card to the sheet, in a gentle curve. Along the thread, one small **pine** clay bead travels slowly from the card to the sheet; when it arrives, one line-bar on the sheet shifts a few pixels into a new position, as if being reordered.
- **Motion:** slow and even. The bead's trip eases over about 1.6 s; the line-bar settles over about 0.5 s. Loop length 4–5 s, joining seamlessly.
- **Poster:** `resume-tailor-poster.webp`: the bead halfway along the thread.

### 3. `resume-ats`: still
- **Where:** the ATS check panel in the editor, before the first check.
- **Size:** 320 × 240 (2×), shown at 160 × 120.
- **Scene:** a white paper sheet tilted slightly, its lower half passing down through a shallow round clay sieve (a raised clay ring with a pressed-in mesh of soft round holes). Below the sieve, a few small clay line-bars have fallen through in a neat little row, like text being read out. The sieve's rim is clay; one small **pine** stone rests on the rim as the single accent.

## Checklist for the maker
- [ ] Top-left light and the same 30° camera on every file.
- [ ] At most one pine object per image. No amber (these aren't rewards) and no copper (nothing went wrong).
- [ ] Line-bars on paper are abstract rounded grey bars, never letters or numbers.
- [ ] Transparent background, about 8% margin, shadows falling to the bottom-right.
- [ ] `name.webp` and `name@2x.webp` for stills. An animated WebP under 600 KB plus `-poster.webp` for the loop.

## When the files arrive
Set `ready: true` for `resume-empty`, `resume-tailor` and `resume-ats` in `src/components/art/manifest.ts`. Until then the app draws the coded clay stand-in.
