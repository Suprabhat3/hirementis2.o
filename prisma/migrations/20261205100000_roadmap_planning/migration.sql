-- Phase 4: quick-check answers on the goal, plan details and failure reason on
-- the roadmap, and a log of library duplicate checks (IMPLEMENTATION_PLAN.md § 5.5).
-- CreateEnum
CREATE TYPE "DedupeDecision" AS ENUM ('REUSED', 'AI_SAME', 'AI_DIFFERENT', 'CREATED');

-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "quickCheck" JSONB;

-- AlterTable
ALTER TABLE "Roadmap" ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "plan" JSONB;

-- CreateTable
CREATE TABLE "LibraryDecision" (
    "id" TEXT NOT NULL,
    "proposedTitle" TEXT NOT NULL,
    "nearestId" TEXT,
    "similarity" DOUBLE PRECISION,
    "decision" "DedupeDecision" NOT NULL,
    "moduleId" TEXT NOT NULL,
    "roadmapId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LibraryDecision_createdAt_idx" ON "LibraryDecision"("createdAt");

