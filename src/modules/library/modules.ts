import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { DedupeDecision, ModuleLevel } from "@/generated/prisma/enums";
import { embed, runStructured, toVectorLiteral } from "@/lib/ai";
import { libraryDedupePrompt } from "@/lib/ai/prompts/library-dedupe";
import { dedupeVerdictSchema } from "@/lib/ai/schemas/library";
import type { ModuleOutline } from "@/lib/ai/schemas/roadmap";
import { getDatabase } from "@/lib/db";

import { findNearestModules } from "./search";

export type ModuleProposal = {
  title: string;
  summary: string;
  level: ModuleLevel;
  /** An existing LibraryModule id, already resolved by the caller (new parents are created first). */
  parentId: string | null;
  tags: string[];
  outline: ModuleOutline;
};

/** At or above this similarity the nearest module is reused without asking. */
export const REUSE_AT = 0.9;
/** From here up to REUSE_AT, library.dedupe decides. Below it, a new module is created. */
export const ASK_AT = 0.8;

const MODULE_PROMPT_VERSION = "library.module@1";
/** Matches shown to library.dedupe; more adds cost without changing the answer. */
const MAX_DEDUPE_MATCHES = 3;

/**
 * The text a module is embedded from (IMPLEMENTATION_PLAN.md § 5.5): title,
 * summary, and the outline's topics and outcomes. Unit titles are left out
 * because they repeat the topics and are mostly "Quiz" or "Flashcards".
 */
export function moduleEmbeddingText(module: {
  title: string;
  summary: string;
  outline: Pick<ModuleOutline, "topics" | "outcomes">;
}) {
  return [
    module.title,
    module.summary,
    `Topics: ${module.outline.topics.join("; ")}`,
    `Outcomes: ${module.outline.outcomes.join("; ")}`,
  ].join("\n");
}

/**
 * Turn a planner's proposed module into a library module id
 * (IMPLEMENTATION_PLAN.md § 5.5): embed it, compare with the nearest module,
 * then reuse (≥ 0.90), ask library.dedupe (0.80–0.90) or create (< 0.80).
 * A created module gets its embedding and OUTLINE LibraryUnit rows from
 * outline.units. Every call writes one LibraryDecision row.
 *
 * usageCount is not touched here: the planner counts the modules a roadmap
 * actually uses, which can differ from the ones resolved.
 */
export async function resolveProposedModule(
  proposal: ModuleProposal,
  context: { roadmapId: string | null; userId: string | null },
): Promise<{ moduleId: string; decision: DedupeDecision }> {
  const [embedding] = await embed([moduleEmbeddingText(proposal)], context.userId);
  const matches = await findNearestModules(embedding, MAX_DEDUPE_MATCHES);
  const nearest = matches[0] ?? null;

  let moduleId: string;
  let decision: DedupeDecision;

  if (nearest && nearest.similarity >= REUSE_AT) {
    moduleId = nearest.id;
    decision = "REUSED";
  } else if (nearest && nearest.similarity >= ASK_AT) {
    const sameAsId = await askIfSame(proposal, matches.filter((match) => match.similarity >= ASK_AT), context.userId);
    if (sameAsId) {
      moduleId = sameAsId;
      decision = "AI_SAME";
    } else {
      moduleId = await createModule(proposal, embedding);
      decision = "AI_DIFFERENT";
    }
  } else {
    moduleId = await createModule(proposal, embedding);
    decision = "CREATED";
  }

  // Logged so the thresholds can be tuned on real data.
  await getDatabase().libraryDecision.create({
    data: {
      proposedTitle: proposal.title,
      nearestId: nearest?.id ?? null,
      similarity: nearest?.similarity ?? null,
      decision,
      moduleId,
      roadmapId: context.roadmapId,
    },
  });

  return { moduleId, decision };
}

/** Ask library.dedupe; returns a matched id only if it is one we offered. */
async function askIfSame(
  proposal: ModuleProposal,
  matches: { id: string; title: string; summary: string }[],
  userId: string | null,
) {
  const input = JSON.stringify(
    {
      proposal: {
        title: proposal.title,
        summary: proposal.summary,
        level: proposal.level,
        topics: proposal.outline.topics,
        outcomes: proposal.outline.outcomes,
      },
      existing: matches.map(({ id, title, summary }) => ({ id, title, summary })),
    },
    null,
    2,
  );
  const { data } = await runStructured({
    feature: "library.dedupe",
    prompt: libraryDedupePrompt,
    input,
    schema: dedupeVerdictSchema,
    schemaName: "dedupe_verdict",
    userId,
  });
  // A made-up or mistyped id must not link a roadmap to the wrong module.
  return matches.some((match) => match.id === data.sameAsId) ? data.sameAsId : null;
}

/** How many times to retry when another request takes the same slug first. */
const SLUG_ATTEMPTS = 5;

/**
 * Create the module, its OUTLINE units and its embedding in one transaction,
 * so a module is never searchable without units or present without an embedding.
 */
async function createModule(proposal: ModuleProposal, embedding: number[]): Promise<string> {
  const database = getDatabase();
  const base = slugify(proposal.title);

  for (let attempt = 1; ; attempt++) {
    // Re-read each attempt: a concurrent create may have taken the slug we picked.
    const slug = await nextFreeSlug(base);
    try {
      return await database.$transaction(async (tx) => {
        const siblings = await tx.libraryModule.aggregate({
          where: { parentId: proposal.parentId },
          _max: { order: true },
        });
        const created = await tx.libraryModule.create({
          data: {
            slug,
            title: proposal.title,
            summary: proposal.summary,
            level: proposal.level,
            tags: proposal.tags,
            parentId: proposal.parentId,
            order: (siblings._max.order ?? -1) + 1,
            outline: proposal.outline,
            status: "OUTLINE",
            promptVer: MODULE_PROMPT_VERSION,
            units: {
              create: proposal.outline.units.map((unit, order) => ({
                type: unit.type,
                title: unit.title,
                order,
                status: "OUTLINE",
              })),
            },
          },
          select: { id: true },
        });
        // Prisma can't write Unsupported columns, so the vector goes in with raw SQL.
        await tx.$executeRaw`
          UPDATE "LibraryModule" SET "embedding" = ${toVectorLiteral(embedding)}::vector WHERE "id" = ${created.id}
        `;
        return created.id;
      });
    } catch (error) {
      const slugTaken =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && attempt < SLUG_ATTEMPTS;
      if (!slugTaken) throw error;
    }
  }
}

/** The base slug, or base-2, base-3… for the first one not yet used. */
async function nextFreeSlug(base: string) {
  const taken = new Set(
    (
      await getDatabase().libraryModule.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      })
    ).map((row) => row.slug),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** "Asynchronous JavaScript" → "asynchronous-javascript"; "C++" → "c-plus-plus". */
function slugify(title: string) {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return slug || "module";
}
