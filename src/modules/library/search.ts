import "server-only";

import type { ModuleLevel } from "@/generated/prisma/enums";
import { embed, toVectorLiteral } from "@/lib/ai";
import { getDatabase } from "@/lib/db";

export type LibraryCandidate = {
  id: string;
  title: string;
  summary: string;
  level: ModuleLevel;
  parentId: string | null;
  /** Ancestor titles, root first, e.g. ["JavaScript", "Async JavaScript"]. */
  path: string[];
  children: { id: string; title: string }[];
  /** Units outlined for it, so the planner can name units to skip. */
  units: { title: string; type: "LESSON" | "QUIZ" | "FLASHCARDS" }[];
  /** Best cosine similarity (0–1) to any of the queries. */
  similarity: number;
};

/** How deep the ancestor walk may go; guards against a cycle in bad data. */
const MAX_DEPTH = 20;

/**
 * Embed each query (a gap's searchText) and return the closest library
 * modules across all of them, de-duplicated, best first. Only modules that
 * aren't RETIRED. Empty library → [].
 */
export async function findCandidates(
  queries: string[],
  options?: { perQuery?: number; limit?: number; userId?: string | null },
): Promise<LibraryCandidate[]> {
  const perQuery = options?.perQuery ?? 5;
  const limit = options?.limit ?? 24;
  const texts = queries.map((query) => query.trim()).filter(Boolean);
  if (texts.length === 0) return [];

  // One embeddings call for every query keeps cost and latency flat.
  const vectors = await embed(texts, options?.userId ?? null);
  const results = await Promise.all(vectors.map((vector) => findNearestModules(vector, perQuery)));

  // A module close to several gaps appears once, with its best score.
  const best = new Map<string, number>();
  for (const match of results.flat()) {
    best.set(match.id, Math.max(best.get(match.id) ?? 0, match.similarity));
  }
  const ranked = [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  if (ranked.length === 0) return [];
  const ids = ranked.map(([id]) => id);

  const database = getDatabase();
  const [modules, ancestors] = await Promise.all([
    database.libraryModule.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        title: true,
        summary: true,
        level: true,
        parentId: true,
        children: {
          where: { status: { not: "RETIRED" } },
          orderBy: { order: "asc" },
          select: { id: true, title: true },
        },
        units: { orderBy: { order: "asc" }, select: { title: true, type: true } },
      },
    }),
    // Every candidate's ancestors in one round trip, nearest parent at depth 1.
    database.$queryRaw<{ startId: string; title: string; depth: number }[]>`
      WITH RECURSIVE ancestors AS (
        SELECT m."id" AS "startId", p."title", p."parentId", 1 AS "depth"
        FROM "LibraryModule" m
        JOIN "LibraryModule" p ON p."id" = m."parentId"
        WHERE m."id" = ANY(${ids}::text[])
        UNION ALL
        SELECT a."startId", p."title", p."parentId", a."depth" + 1
        FROM ancestors a
        JOIN "LibraryModule" p ON p."id" = a."parentId"
        WHERE a."depth" < ${MAX_DEPTH}
      )
      SELECT "startId", "title", "depth" FROM ancestors ORDER BY "startId", "depth" DESC
    `,
  ]);

  const paths = new Map<string, string[]>();
  for (const row of ancestors) {
    const path = paths.get(row.startId) ?? [];
    path.push(row.title);
    paths.set(row.startId, path);
  }

  const byId = new Map(modules.map((row) => [row.id, row]));
  return ranked.flatMap(([id, similarity]) => {
    const row = byId.get(id);
    // Deleted between the search and the lookup: drop it rather than fail.
    if (!row) return [];
    return [{ ...row, path: paths.get(id) ?? [], similarity }];
  });
}

/** Nearest modules to one embedding by cosine similarity (1 − `<=>`), best first. */
export async function findNearestModules(
  embedding: number[],
  limit: number,
): Promise<{ id: string; title: string; summary: string; similarity: number }[]> {
  const vector = toVectorLiteral(embedding);
  const rows = await getDatabase().$queryRaw<{ id: string; title: string; summary: string; similarity: number }[]>`
    SELECT "id", "title", "summary", 1 - ("embedding" <=> ${vector}::vector) AS "similarity"
    FROM "LibraryModule"
    WHERE "embedding" IS NOT NULL AND "status" <> 'RETIRED'
    ORDER BY "embedding" <=> ${vector}::vector
    LIMIT ${limit}
  `;
  // The driver may hand back float8 as a string; the callers compare numbers.
  return rows.map((row) => ({ ...row, similarity: Number(row.similarity) }));
}
