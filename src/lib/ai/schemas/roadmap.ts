import { z } from "zod";

/*
 * Output schemas for roadmap.questions, roadmap.assess and roadmap.plan
 * (IMPLEMENTATION_PLAN.md § 5.4, § 5.6), plus the JSON shapes stored on Goal
 * and Roadmap. OpenAI strict structured output needs every key present, so
 * "nothing" is null or an empty list, never a missing key.
 */

// ---------- roadmap.questions → Goal.quickCheck ----------

export const quickCheckSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.string().describe('Short stable id: "q1", "q2", …'),
        prompt: z.string().describe("One plain question, e.g. 'How comfortable are you writing SQL joins?'"),
        choices: z
          .array(
            z.object({
              id: z.string().describe('"a", "b", "c", …'),
              label: z.string().describe("A short answer the user can tap, under 60 characters."),
            }),
          )
          .describe("3 to 5 choices, from least to most experience. The last can be 'Not sure'."),
      }),
    )
    .describe("4 to 6 questions about the gaps this profile leaves open for this goal."),
});

export type QuickCheck = z.infer<typeof quickCheckSchema>;
export type QuickCheckQuestion = QuickCheck["questions"][number];

/** Stored on Goal.quickCheck. `goalKey` ties the questions to the goal text they were written for. */
export type QuickCheckRecord = {
  promptVersion: string;
  goalKey: string;
  questions: QuickCheckQuestion[];
  /** questionId → choiceId. Empty until the user answers. */
  answers: Record<string, string>;
  answeredAt: string | null;
};

// ---------- roadmap.assess → Roadmap.assessment ----------

const level = z.number().describe("0 = never used, 1 = heard of it, 3 = uses it at work or in projects, 5 = expert.");

export const skillSnapshotSchema = z.object({
  summary: z.string().describe("Two or three sentences on where this person stands against the goal."),
  strengths: z.array(
    z.object({
      skill: z.string(),
      level,
      evidence: z.string().describe("What in their own profile or answers shows this. Quote or name it."),
    }),
  ),
  gaps: z
    .array(
      z.object({
        skill: z.string(),
        size: z.enum(["small", "medium", "large"]),
        whyItMatters: z.string().describe("Why this gap matters for this goal specifically."),
        searchText: z
          .string()
          .describe("A neutral topic description to search a course library with, e.g. 'SQL joins, grouping and indexes'."),
      }),
    )
    .describe("Most important first."),
  skills: z
    .array(z.object({ name: z.string(), level, confidence: z.number().describe("0 to 1.") }))
    .describe("Every skill judged, strengths and gaps alike."),
});

export type SkillSnapshot = z.infer<typeof skillSnapshotSchema>;

// ---------- roadmap.plan ----------

export const moduleOutlineSchema = z.object({
  topics: z.array(z.string()),
  outcomes: z.array(z.string()).describe("What a learner can do after this module."),
  units: z
    .array(z.object({ type: z.enum(["LESSON", "QUIZ", "FLASHCARDS"]), title: z.string() }))
    .describe("Usually 1–3 lessons, then a quiz; flashcards where there's a lot to remember."),
});

export type ModuleOutline = z.infer<typeof moduleOutlineSchema>;

export const roadmapPlanSchema = z.object({
  title: z.string().describe("e.g. 'Backend engineer, from Django projects to interview-ready'."),
  summary: z.string(),
  phases: z.array(
    z.object({
      title: z.string().describe("e.g. 'Fill the gaps', 'Go deeper', 'Interview-ready'."),
      summary: z.string(),
      items: z.array(
        z.object({
          moduleRef: z
            .string()
            .describe("A leaf module: the id of a candidate or a listed child, exactly as given, or the key of a module in newModules."),
          why: z.string().describe("Why this is in their roadmap, tied to their own background. Speak to them as 'you'."),
          skip: z.array(z.string()).describe("Unit titles of this module they can skip because they already know them."),
          emphasise: z.array(z.string()).describe("Topics to spend extra time on."),
          estHours: z.number(),
          dependsOn: z.array(z.string()).describe("moduleRefs of items that must come first."),
          optional: z.boolean(),
        }),
      ),
    }),
  ),
  newModules: z
    .array(
      z.object({
        key: z.string().describe('Local key used in moduleRef, e.g. "new-1".'),
        title: z.string().describe("A plain topic name, e.g. 'Asynchronous JavaScript'. No audience or level words."),
        summary: z.string().describe("Neutral, for any learner. Nothing about this user."),
        level: z.enum(["FOUNDATION", "CORE", "ADVANCED"]),
        parentId: z.string().nullable().describe("A candidate or child module id it belongs under, or null."),
        parentKey: z.string().nullable().describe("The key of another new module it belongs under, or null."),
        topLevelReason: z
          .string()
          .nullable()
          .describe("Only when both parentId and parentKey are null: why no existing parent fits."),
        tags: z.array(z.string()),
        outline: moduleOutlineSchema,
      }),
    )
    .describe("Only for needs no candidate covers. Each leaf is roughly 2–6 hours of work."),
  skipped: z
    .array(z.object({ topic: z.string(), reason: z.string() }))
    .describe("Things a generic roadmap would include that this person can skip, and why."),
  fitNote: z.string().describe("One or two honest sentences on whether this fits their time and date."),
});

export type RoadmapPlan = z.infer<typeof roadmapPlanSchema>;

/** Stored on Roadmap.plan for the roadmap view. */
export type RoadmapPlanRecord = {
  promptVersion: string;
  phases: { index: number; title: string; summary: string }[];
  skipped: { topic: string; reason: string }[];
  fit: {
    estimatedHours: number;
    /** hoursPerWeek × weeks until the target date, or null without a date. */
    availableHours: number | null;
    fits: boolean | null;
    note: string;
  };
};

/** RoadmapItem.focus. */
export type ItemFocus = { skip: string[]; emphasise: string[] };
