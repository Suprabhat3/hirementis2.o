# Asset brief: the AI interviewer (interview room)

Follow the [Sage Clay asset rules](README.md) for material, light and colour. The interviewer is an approved exception to the general asset rule on depicting people.

## What it's for

The interview room shows the AI interviewer in a video tile. We don't lip-sync to the real voice. Instead we switch between short loops:
- a **speaking** loop while the interviewer talks;
- a **listening** loop while the candidate talks.

The switch is a 150 ms crossfade, so the loops must share framing, lighting and pose at their first and last frames.

## The character

- **Style:** a natural head-and-shoulders portrait with a subtle matte clay finish, facing the camera almost straight on (about 10° to the left), centred.
- **Look:** an approachable woman aged around 30–40, with ordinary facial proportions, warm mid-brown skin, dark hair and a small, relaxed smile. Use an original likeness.
- **Clothes:** a simple collared top in clay `#EDF3EE`, with one pine `#0E6B56` detail (a lapel pin or the collar trim). That's the only pine element.
- **Background:** flat stage pine `#12392F`, edge to edge, with no gradient, vignette, props, desk or room behind.
- **Light:** soft key from the top-left, as in every Sage Clay asset. The shadow side of the face falls to the bottom-right. No rim light, no coloured light.
- **No** text, logos, glasses glare, jewellery shine, hands in frame, or blue or purple anywhere.

## Files

Deliver everything under `public/interview/`.

| File | Length | Content |
|---|---|---|
| `interviewer-listening.mp4` / `.webm` | 10–12 s | Mouth closed with a soft, attentive expression. One or two slow nods, natural blinks (every 3–5 s), a slight head tilt partway through, then back. |
| `interviewer-speaking-a.mp4` / `.webm` | 8–10 s | Talking with generic, universal mouth shapes (open, round, closed), not matched to any words. Small head movements and raised eyebrows on a "point". Blinks. |
| `interviewer-speaking-b.mp4` / `.webm` | 8–10 s | A second speaking take with a different rhythm and head movement, so alternating takes don't look repetitive. |
| `interviewer-listening.webp` | still | The first frame of the listening loop, used as the poster and the reduced-motion still. |
| `interviewer-speaking.webp` | still | A mid-speech frame (mouth slightly open), shown under reduced motion while the interviewer talks. |

### Video specs

- **Size:** 1280 × 720 (16:9), 25 fps, **no audio track**.
- **Encoding:** MP4 as H.264, yuv420p, `+faststart`, ≤ 1.5 MB per clip. WebM as VP9, ≤ 1.2 MB per clip.
- **Seamless loops:** the last frame must match the first frame. Every clip starts and ends on the **same neutral pose** (mouth closed, eyes open, head centred), so any loop can crossfade into any other.
- **Same framing in every clip:** head top about 18% from the top edge, chin about 62% down, the face centred horizontally. The camera doesn't move: no zoom, pan or cuts.
- Movement should be gentle. Nothing should move fast enough to blur at 25 fps.

## Checks before delivery

- [ ] Put all three loops side by side at frame 0: the pose, framing and light are identical.
- [ ] Loop each one 5 times: no visible jump at the seam.
- [ ] At 320 × 180 (the mobile tile), the face still reads and the expression is clear.
- [ ] No pine except the one detail, and no mint at all.
