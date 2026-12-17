/**
 * Every generated illustration the app uses, from the briefs in docs/assets/.
 * When a file is delivered into public/illustrations/<folder>/, set its
 * `ready` to true. Until then <Illustration> draws a geometric clay stand-in.
 *
 * - still:    <name>.webp and <name>@2x.webp
 * - loop/once: <name>.webp (animated, 2×) and <name>-poster.webp (reduced motion)
 * Width and height are the 1× display size.
 */
export type ArtDefinition = {
  folder: "entry" | "onboarding" | "states" | "report" | "resume";
  motion: "still" | "loop" | "once";
  width: number;
  height: number;
  ready: boolean;
  /** Which stand-in to draw until the file arrives. */
  standIn: "stones" | "wave" | "settled" | "faded" | "tipped";
};

export const ART = {
  "interview-stage": { folder: "entry", motion: "still", width: 300, height: 160, ready: true, standIn: "stones" },
  "hero-resume": { folder: "entry", motion: "still", width: 64, height: 48, ready: true, standIn: "stones" },
  "hero-skill-map": { folder: "entry", motion: "still", width: 64, height: 48, ready: true, standIn: "stones" },
  "auth-path-start": { folder: "entry", motion: "still", width: 144, height: 100, ready: true, standIn: "stones" },
  "onboarding-step-basics": { folder: "onboarding", motion: "still", width: 320, height: 240, ready: true, standIn: "stones" },
  "onboarding-step-import": { folder: "onboarding", motion: "still", width: 320, height: 240, ready: true, standIn: "stones" },
  "onboarding-step-review": { folder: "onboarding", motion: "still", width: 320, height: 240, ready: true, standIn: "settled" },
  "import-idle": { folder: "onboarding", motion: "loop", width: 280, height: 200, ready: true, standIn: "stones" },
  "import-reading": { folder: "onboarding", motion: "loop", width: 280, height: 200, ready: true, standIn: "wave" },
  "import-done": { folder: "onboarding", motion: "once", width: 280, height: 200, ready: true, standIn: "settled" },
  "import-failed": { folder: "onboarding", motion: "still", width: 280, height: 200, ready: true, standIn: "faded" },
  "onboarding-finish": { folder: "onboarding", motion: "once", width: 800, height: 500, ready: true, standIn: "settled" },
  "empty-fill-by-hand": { folder: "states", motion: "loop", width: 200, height: 200, ready: true, standIn: "stones" },
  "state-unavailable": { folder: "states", motion: "still", width: 200, height: 200, ready: true, standIn: "faded" },
  "state-error": { folder: "states", motion: "still", width: 200, height: 200, ready: true, standIn: "tipped" },
  "loading-stones": { folder: "states", motion: "loop", width: 200, height: 100, ready: true, standIn: "wave" },
  // docs/assets/report.md (Phase 8): coded stand-ins until delivered.
  "report-writing": { folder: "report", motion: "loop", width: 280, height: 200, ready: false, standIn: "wave" },
  "report-verdict-strong": { folder: "report", motion: "still", width: 160, height: 120, ready: false, standIn: "settled" },
  "report-verdict-lean": { folder: "report", motion: "still", width: 160, height: 120, ready: false, standIn: "stones" },
  "report-verdict-not-yet": { folder: "report", motion: "still", width: 160, height: 120, ready: false, standIn: "stones" },
  "empty-no-reports": { folder: "report", motion: "still", width: 200, height: 200, ready: false, standIn: "stones" },
  // docs/assets/app-states.md (dashboard, roadmap, error pages): delivered 2026-12-09.
  "page-not-found": { folder: "states", motion: "still", width: 320, height: 240, ready: true, standIn: "faded" },
  "page-error": { folder: "states", motion: "still", width: 320, height: 240, ready: true, standIn: "tipped" },
  "today-done": { folder: "states", motion: "still", width: 160, height: 120, ready: true, standIn: "settled" },
  "item-locked": { folder: "states", motion: "still", width: 160, height: 120, ready: true, standIn: "faded" },
  "roadmap-planning": { folder: "states", motion: "loop", width: 280, height: 200, ready: true, standIn: "wave" },
  "dashboard-next-step": { folder: "states", motion: "still", width: 160, height: 120, ready: true, standIn: "stones" },
  // docs/assets/resume.md (resume builder).
  "resume-empty": { folder: "resume", motion: "still", width: 200, height: 200, ready: true, standIn: "stones" },
  "resume-tailor": { folder: "resume", motion: "loop", width: 280, height: 200, ready: true, standIn: "wave" },
  "resume-ats": { folder: "resume", motion: "still", width: 160, height: 120, ready: true, standIn: "settled" },
} as const satisfies Record<string, ArtDefinition>;

export type ArtName = keyof typeof ART;
