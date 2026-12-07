import "server-only";

import { inngest } from "@/inngest/client";
import { jdSubmitted } from "@/inngest/events";
import { AiOutputError, AiUnavailableError, runStructured } from "@/lib/ai";
import { jdParsePrompt } from "@/lib/ai/prompts/jd-parse";
import { parsedJobSchema, type ParsedJob } from "@/lib/ai/schemas/job";
import { getDatabase } from "@/lib/db";

import { JOB_FAILED, JOB_LIMITS, JOB_NOT_A_JOB, JOB_UNAVAILABLE } from "./config";
import { jobLabel } from "./read";

/*
 * `jd/submitted` → read the pasted post with `jd.parse` → save it on the
 * JobDescription and name the goal after it (IMPLEMENTATION_PLAN.md § 5.11).
 * Expected failures (AI off, unusable output, not a job post) are saved at
 * once with a reason; anything else is retried, then saved as JOB_FAILED.
 */

async function saveFailure(jobDescriptionId: string, error: string) {
  await getDatabase().jobDescription.updateMany({
    where: { id: jobDescriptionId, status: { in: ["PENDING", "PROCESSING"] } },
    data: { status: "FAILED", error },
  });
}

const text = (value: string) => value.replace(/\s+/g, " ").trim();

/** Trim the output to what pages and prompts use: no blanks, no repeated skills, capped lists. */
function tidy(job: ParsedJob): ParsedJob {
  const seen = new Set<string>();
  const skills = job.skills
    .map((skill) => ({ ...skill, name: text(skill.name).slice(0, 80), detail: text(skill.detail).slice(0, 200) }))
    .filter((skill) => {
      const key = skill.name.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, JOB_LIMITS.skills);
  const list = (lines: string[], max: number) => lines.map((line) => text(line).slice(0, 300)).filter(Boolean).slice(0, max);
  return {
    ...job,
    title: text(job.title).slice(0, 100),
    company: job.company ? text(job.company).slice(0, 80) || null : null,
    summary: text(job.summary).slice(0, 600),
    responsibilities: list(job.responsibilities, JOB_LIMITS.responsibilities),
    skills,
    interviewHints: list(job.interviewHints, JOB_LIMITS.interviewHints),
  };
}

export const parseJobJob = inngest.createFunction(
  {
    id: "jd-parse",
    triggers: [jdSubmitted],
    retries: 2,
    concurrency: { key: "event.data.jobDescriptionId", limit: 1 },
    onFailure: async ({ event }) => saveFailure(event.data.event.data.jobDescriptionId, JOB_FAILED),
  },
  async ({ event, step }) => {
    const { jobDescriptionId, userId } = event.data;
    // One step, so the post itself never sits in Inngest's step history.
    return step.run("parse-and-save", async () => {
      const db = getDatabase();
      const claimed = await db.jobDescription.updateMany({
        where: { id: jobDescriptionId, userId, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "PROCESSING" },
      });
      if (!claimed.count) return { skipped: true };
      const { rawText } = await db.jobDescription.findUniqueOrThrow({ where: { id: jobDescriptionId }, select: { rawText: true } });

      let job: ParsedJob;
      try {
        const { data } = await runStructured({
          feature: "jd.parse", prompt: jdParsePrompt, schema: parsedJobSchema, schemaName: "parsed_job",
          userId, input: rawText, maxOutputTokens: 4_000, timeoutMs: 60_000,
        });
        job = tidy(data);
      } catch (error) {
        if (error instanceof AiUnavailableError) {
          await saveFailure(jobDescriptionId, JOB_UNAVAILABLE);
          return { failed: true };
        }
        if (error instanceof AiOutputError) {
          console.error("[jobs] jd.parse gave an unusable result.", error);
          await saveFailure(jobDescriptionId, JOB_FAILED);
          return { failed: true };
        }
        throw error;
      }
      if (!job.isJobDescription || !job.skills.length) {
        await saveFailure(jobDescriptionId, JOB_NOT_A_JOB);
        return { failed: true };
      }

      await db.$transaction(async (tx) => {
        const saved = await tx.jobDescription.updateMany({
          where: { id: jobDescriptionId, status: "PROCESSING" },
          data: { status: "DONE", parsed: job, title: job.title || null, company: job.company, error: null },
        });
        if (!saved.count) return;
        // A goal with a roadmap keeps its name; one still waiting for the post is named after it.
        await tx.goal.updateMany({
          where: { jobDescriptionId, userId, roadmaps: { none: { status: { not: "FAILED" } } } },
          data: { targetRole: jobLabel(job) },
        });
      });
      return { done: true };
    });
  },
);
