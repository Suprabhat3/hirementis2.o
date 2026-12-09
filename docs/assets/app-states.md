# Asset brief: app states (dashboard, roadmap, learning, error pages)

Read [README.md](README.md) first for the Sage Clay look, colours, file formats and delivery rules. These assets sit inside the signed-in app (`/dashboard`, `/roadmap`, `/roadmap/items/…`) and on the site-wide "page not found" and "something went wrong" pages, all on the sage page or on white paper.

Folder: `public/illustrations/states/`

This set is quiet and practical. It fills space on wide screens so pages don't feel empty, and it tells the state at a glance. Nothing celebrates loudly and nothing alarms. There are no people, faces, hands, text or numbers.

## Files

### 1. `page-not-found`: still
- **Where:** the 404 page, beside "We can't find that page".
- **Size:** 640 × 480 (2×), shown at 320 × 240.
- **Scene:** a short pressed groove in a clay slab, running left to right. The first two stones sit in it (clay). Where the third stone should be there is an empty round socket pressed into the groove, and the groove simply ends a little after it. One small **pine** stone rests on the slab just outside the groove, as if it was picked up and put down nearby. It should read "this spot is empty", not "broken".

### 2. `page-error`: still
- **Where:** the "Something went wrong" page (any unexpected error).
- **Size:** 640 × 480 (2×), shown at 320 × 240.
- **Scene:** the same groove and slab. One clay stone has tipped out of its socket and lies on its side next to the groove. A single small **copper** notch mark sits on the rim of the empty socket. The other stones stay in place. Calm, fixable: nothing cracked or scattered.

### 3. `today-done`: still
- **Where:** the dashboard's "Today" card once every item on the roadmap is done.
- **Size:** 320 × 240 (2×), shown at 160 × 120.
- **Scene:** three clay stones raised neatly in a short groove, the last one **pine**. One small **amber** XP coin (blank face, no numbers) leans against the last stone. This is the one reward image in the set, so amber is allowed here.

### 4. `item-locked`: still
- **Where:** a roadmap item that is waiting on earlier items, and the dashboard's "Today" card when nothing is open yet.
- **Size:** 320 × 240 (2×), shown at 160 × 120.
- **Scene:** one clay stone pressed down into its socket (sunk, not raised), with a small clay padlock (same clay colour, no metal) resting on top of it. Behind it, a groove leads back to one **pine** stone, the item that has to be finished first.

### 5. `roadmap-planning`: animated loop
- **Where:** the roadmap page while a roadmap is being planned (about 30–60 seconds).
- **Size:** 560 × 400 (2×), shown at 280 × 200.
- **Scene:** an empty winding groove pressed into a clay slab. Clay stones drop gently into the groove one after another, left to right, each settling with a tiny squash. The first stone placed is **pine**. When four stones are in, they sink back into the slab together and the groove is empty again.
- **Motion:** each stone drops over about 0.5 s with a soft ease-out; about 0.4 s between stones. Loop 4–5 s, joining seamlessly.
- **Poster:** `roadmap-planning-poster.webp`: two stones placed, two sockets still empty.

### 6. `dashboard-next-step`: still
- **Where:** the dashboard's "Up next" card, beside the next roadmap item to start.
- **Size:** 320 × 240 (2×), shown at 160 × 120.
- **Scene:** a short groove with two raised clay stones behind and one **pine** stone at the front, slightly lifted as if about to be placed. An empty socket waits just ahead of it.

## Checklist for the maker
- [ ] Top-left light and the same 30° camera on every file; the groove and slab look the same across files 1, 2, 4 and 5.
- [ ] At most one pine object per image. Amber only in `today-done`. Copper only in `page-error`, small.
- [ ] Transparent background, about 8% margin, shadows falling to the bottom-right.
- [ ] `name.webp` and `name@2x.webp` for stills. An animated WebP under 600 KB plus `-poster.webp` for the loop.
- [ ] When a file lands, set its `ready` to `true` in `src/components/art/manifest.ts`.
