import type { ItemStatus, ModuleLevel, RoadmapStatus } from "@/generated/prisma/enums";
import type { QuickCheckQuestion, RoadmapPlanRecord } from "@/lib/ai/schemas/roadmap";

/*
 * Shapes the roadmap pages render. Produced by src/modules/roadmap/queries.ts,
 * so pages never read JSON columns directly.
 */

export type QuickCheckView =
  | {
      kind: "ready";
      goal: { id: string; targetRole: string; hoursPerWeek: number | null; targetDate: Date | null };
      questions: QuickCheckQuestion[];
      /** questionId → choiceId, from an earlier visit. */
      answers: Record<string, string>;
    }
  /** No active goal, or the active goal already has a roadmap: start at /roadmap/new. */
  | { kind: "no-goal" }
  /** A roadmap is already being planned or is active for this goal: go to /roadmap. */
  | { kind: "has-roadmap" }
  /** AI is off (no key) or failed. The user can still create the roadmap without the quick check. */
  | { kind: "unavailable"; goal: { id: string; targetRole: string } }
  /** Too many new question sets today. Same escape hatch as "unavailable". */
  | { kind: "rate-limited"; goal: { id: string; targetRole: string } };

export type RoadmapItemView = {
  id: string;
  phase: number;
  order: number;
  status: ItemStatus;
  optional: boolean;
  why: string;
  estHours: number | null;
  /** Unit titles or child module titles this user can skip. */
  skip: string[];
  emphasise: string[];
  /** Titles of the items this one waits for. */
  dependsOn: string[];
  waitingOn: string[];
  module: { id: string; title: string; summary: string; level: ModuleLevel };
};

export type RoadmapView = {
  id: string;
  status: RoadmapStatus;
  title: string;
  summary: string | null;
  /** Shown with status FAILED. The credit has already been refunded. */
  failureReason: string | null;
  createdAt: Date;
  goal: { id: string; targetRole: string; hoursPerWeek: number | null; targetDate: Date | null };
  /** Null while PLANNING or after FAILED. */
  plan: RoadmapPlanRecord | null;
  phases: { index: number; title: string; summary: string; items: RoadmapItemView[] }[];
  /** While a rebuild is planning, the roadmap still in use. */
  rebuilding: boolean;
  canRebuild: boolean;
};

/** Result of the createRoadmap / rebuildRoadmap actions when they don't redirect. */
export type RoadmapActionResult = {
  ok: false;
  message: string;
  /** Set when credits ran out: when the next one arrives. */
  resetsAt?: string;
} | null;
