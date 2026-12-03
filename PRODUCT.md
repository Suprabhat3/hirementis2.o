# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary:** college students and fresh graduates preparing for their first technical interviews (campus placements, internships, first jobs). They practise alone, often on a laptop, in the weeks before a real interview date.
- **Secondary:** early-career professionals switching jobs or roles. Technical-first, but any domain must work.

## Product Purpose
HireMentis gets someone ready for a specific interview before it happens. It reads their profile and resume, estimates their skills, builds a role-based learning path, and lets them rehearse in a real-time AI video interview, then tells them exactly what to fix. Success: the user walks into the real interview having already done it.

## Positioning
**The interview is earned, not opened.** The AI mock interview for a module unlocks only after the user finishes that module's path, which was built from their own resume and target role. They never practise cold. Every interview ends in a report that updates their profile and feeds the next path, so preparation is a loop: profile → target → path → interview → report → back to path.

## Operating Context
- Inputs: resume upload, profile, a chosen role or a pasted job description.
- Learning path: modules and tasks with XP, streaks and badges (gamified).
- Interview: real-time voice/video call with an AI interviewer (Vapi in the MVP), organised in rounds.
- Output: a feedback report (scores, confidence analysis, curated questions, what to try next).

## Capabilities and Constraints
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, PostgreSQL + Prisma + pgvector, OpenAI, Vapi, Better Auth (email OTP + Google), Resend, ImageKit, Inngest. See `docs/IMPLEMENTATION_PLAN.md`.
- No coding interview in v1.
- Undecided: "eye contact" in confidence analysis (needs video analysis that is not planned; speech-only metrics are the alternative); a countdown plan built from the interview date.

## Brand Commitments
- Name: HireMentis.
- The user chose a light, green/teal world with claymorphism ("Sage Clay"); no purple, no AI-style gradient washes, no emoji as icons.
- Approved hero tagline: "Master Your Interview / Before It Happens". Supporting line: "Join thousands of professionals who switched to AI-driven preparation. Get instant feedback, confidence analysis, and curated industry questions." The "thousands" claim ships only once true.
- The in-house design team produces the logo, hero imagery and custom clay assets to the design system's asset list. Designs may use labelled placeholders until then.

## Evidence on Hand
- Logo and brand assets exist with the team (paths not yet in the repo).
- Pre-launch: no user numbers, testimonials, customer logos or benchmarks. Do not invent them; sample data must be labelled.

## Product Principles
1. Never practise cold: every interview is earned by preparation that came from the user's own profile.
2. Name the fix, not just the score: feedback always says what to do next.
3. One clear next step at a time.
4. Students first, but never childish: progress is gamified, the interview is serious.
5. Honest by default: no fake proof, no invented numbers.

## Accessibility & Inclusion
WCAG 2.2 AA. Respect reduced motion and Forced Colors. Must work at 360px width (many students prepare on phones).
