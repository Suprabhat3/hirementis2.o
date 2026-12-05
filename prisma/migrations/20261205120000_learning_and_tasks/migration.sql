CREATE TYPE "PrepareStatus" AS ENUM ('IDLE', 'PREPARING', 'READY', 'RATE_LIMITED', 'FAILED');
CREATE TYPE "ReportReason" AS ENUM ('WRONG_ANSWER', 'INCORRECT_FACT', 'BROKEN_LINK', 'UNCLEAR', 'OTHER');

ALTER TABLE "RoadmapItem" ADD COLUMN "prepareStatus" "PrepareStatus" NOT NULL DEFAULT 'IDLE',
ADD COLUMN "prepareRequestedAt" TIMESTAMP(3);

ALTER TABLE "Task" ADD COLUMN "completedAt" TIMESTAMP(3),
ADD COLUMN "adaptedFromId" TEXT;
ALTER TABLE "TaskAttempt" ADD COLUMN "promptVer" TEXT;

CREATE UNIQUE INDEX "Task_adaptedFromId_key" ON "Task"("adaptedFromId");

CREATE TABLE "ContentReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "libraryUnitId" TEXT NOT NULL,
    "taskId" TEXT,
    "reason" "ReportReason" NOT NULL,
    "note" VARCHAR(1000),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3)[] DEFAULT ARRAY[]::TIMESTAMP(3)[],
    CONSTRAINT "ContentReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContentReport_userId_libraryUnitId_key" ON "ContentReport"("userId", "libraryUnitId");
CREATE INDEX "ContentReport_libraryUnitId_resolvedAt_idx" ON "ContentReport"("libraryUnitId", "resolvedAt");
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentReport" ADD CONSTRAINT "ContentReport_libraryUnitId_fkey" FOREIGN KEY ("libraryUnitId") REFERENCES "LibraryUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

UPDATE "RoadmapItem" AS item
SET "prepareStatus" = 'READY'
WHERE EXISTS (SELECT 1 FROM "Task" WHERE "roadmapItemId" = item.id);

WITH head_start AS (
    SELECT item.id, row_number() OVER (PARTITION BY item."roadmapId" ORDER BY item."order") AS position
    FROM "RoadmapItem" AS item
    JOIN "Roadmap" AS roadmap ON roadmap.id = item."roadmapId"
    WHERE item.status <> 'COMPLETED' AND roadmap.status = 'ACTIVE'
)
UPDATE "RoadmapItem" AS item
SET "prepareStatus" = 'PREPARING'
FROM head_start
WHERE item.id = head_start.id AND head_start.position <= 3 AND item."prepareStatus" = 'IDLE';
