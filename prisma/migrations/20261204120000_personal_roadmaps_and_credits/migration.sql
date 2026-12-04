-- Phase 3: personal roadmaps instead of a shared taxonomy, plus credits
-- (IMPLEMENTATION_PLAN.md § 8).
-- - Drops the taxonomy tables (Domain, Role, Skill, ...) and the old path tables.
-- - Adds the module library, personal roadmaps and credit uses.
-- - Goal, UserSkill, Task, InterviewSession, FeedbackItem and Resume now hold
--   free text or point at the new tables instead of Skill / Role / PathModule.
--
-- No code ever wrote to the dropped or reshaped tables. The guard below stops
-- the migration, rather than losing data, if any of them has rows anyway.
DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Domain', 'Role', 'Skill', 'SkillPrerequisite', 'RoleSkill', 'Assessment',
    'JobDescriptionSkill', 'LearningPath', 'PathModule', 'TaskContent',
    'InterviewQuestionBank', 'UserSkill', 'Goal', 'Task', 'InterviewSession',
    'FeedbackItem', 'Resume'
  ] LOOP
    EXECUTE format('SELECT count(*) FROM %I', t) INTO n;
    IF n > 0 THEN
      RAISE EXCEPTION 'Table "%" has % rows. This migration expects it to be empty; move or delete the rows first.', t, n;
    END IF;
  END LOOP;
END $$;

-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('FREE');

-- CreateEnum
CREATE TYPE "RoadmapStatus" AS ENUM ('PLANNING', 'ACTIVE', 'COMPLETED', 'ARCHIVED', 'FAILED');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('LOCKED', 'AVAILABLE', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ModuleLevel" AS ENUM ('FOUNDATION', 'CORE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('OUTLINE', 'READY', 'RETIRED');

-- CreateEnum
CREATE TYPE "UnitType" AS ENUM ('LESSON', 'QUIZ', 'FLASHCARDS');

-- CreateEnum
CREATE TYPE "CreditKind" AS ENUM ('ROADMAP', 'INTERVIEW');

-- CreateEnum
CREATE TYPE "CreditStatus" AS ENUM ('RESERVED', 'CHARGED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "RefundReason" AS ENUM ('FAILED', 'ENDED_EARLY', 'STALE');

-- AlterEnum
BEGIN;
CREATE TYPE "SkillSource_new" AS ENUM ('RESUME', 'SELF', 'ROADMAP', 'TASK', 'INTERVIEW');
ALTER TABLE "SkillEvidence" ALTER COLUMN "source" TYPE "SkillSource_new" USING ("source"::text::"SkillSource_new");
ALTER TYPE "SkillSource" RENAME TO "SkillSource_old";
ALTER TYPE "SkillSource_new" RENAME TO "SkillSource";
DROP TYPE "SkillSource_old";
COMMIT;

-- AlterEnum
ALTER TYPE "TaskType" ADD VALUE 'PRACTICE';

-- AlterEnum
BEGIN;
CREATE TYPE "TaskStatus_new" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');
ALTER TABLE "Task" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Task" ALTER COLUMN "status" TYPE "TaskStatus_new" USING ("status"::text::"TaskStatus_new");
ALTER TYPE "TaskStatus" RENAME TO "TaskStatus_old";
ALTER TYPE "TaskStatus_new" RENAME TO "TaskStatus";
DROP TYPE "TaskStatus_old";
ALTER TABLE "Task" ALTER COLUMN "status" SET DEFAULT 'TODO';
COMMIT;

-- DropForeignKey
ALTER TABLE "Role" DROP CONSTRAINT "Role_domainId_fkey";

-- DropForeignKey
ALTER TABLE "SkillPrerequisite" DROP CONSTRAINT "SkillPrerequisite_skillId_fkey";

-- DropForeignKey
ALTER TABLE "SkillPrerequisite" DROP CONSTRAINT "SkillPrerequisite_prerequisiteId_fkey";

-- DropForeignKey
ALTER TABLE "RoleSkill" DROP CONSTRAINT "RoleSkill_roleId_fkey";

-- DropForeignKey
ALTER TABLE "RoleSkill" DROP CONSTRAINT "RoleSkill_skillId_fkey";

-- DropForeignKey
ALTER TABLE "UserSkill" DROP CONSTRAINT "UserSkill_skillId_fkey";

-- DropForeignKey
ALTER TABLE "Assessment" DROP CONSTRAINT "Assessment_userId_fkey";

-- DropForeignKey
ALTER TABLE "Assessment" DROP CONSTRAINT "Assessment_goalId_fkey";

-- DropForeignKey
ALTER TABLE "JobDescriptionSkill" DROP CONSTRAINT "JobDescriptionSkill_jobDescriptionId_fkey";

-- DropForeignKey
ALTER TABLE "JobDescriptionSkill" DROP CONSTRAINT "JobDescriptionSkill_skillId_fkey";

-- DropForeignKey
ALTER TABLE "Goal" DROP CONSTRAINT "Goal_roleId_fkey";

-- DropForeignKey
ALTER TABLE "LearningPath" DROP CONSTRAINT "LearningPath_userId_fkey";

-- DropForeignKey
ALTER TABLE "LearningPath" DROP CONSTRAINT "LearningPath_goalId_userId_fkey";

-- DropForeignKey
ALTER TABLE "PathModule" DROP CONSTRAINT "PathModule_pathId_fkey";

-- DropForeignKey
ALTER TABLE "PathModule" DROP CONSTRAINT "PathModule_skillId_fkey";

-- DropForeignKey
ALTER TABLE "TaskContent" DROP CONSTRAINT "TaskContent_skillId_fkey";

-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT "Task_moduleId_fkey";

-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT "Task_contentId_fkey";

-- DropForeignKey
ALTER TABLE "InterviewQuestionBank" DROP CONSTRAINT "InterviewQuestionBank_skillId_fkey";

-- DropForeignKey
ALTER TABLE "InterviewSession" DROP CONSTRAINT "InterviewSession_moduleId_fkey";

-- DropForeignKey
ALTER TABLE "FeedbackItem" DROP CONSTRAINT "FeedbackItem_skillId_fkey";

-- DropForeignKey
ALTER TABLE "Resume" DROP CONSTRAINT "Resume_targetRoleId_fkey";

-- DropForeignKey
ALTER TABLE "Resume" DROP CONSTRAINT "Resume_targetJobDescId_fkey";

-- DropIndex
DROP INDEX "UserSkill_skillId_idx";

-- DropIndex
DROP INDEX "UserSkill_userId_skillId_key";

-- DropIndex
DROP INDEX "Goal_roleId_idx";

-- DropIndex
DROP INDEX "Task_contentId_idx";

-- DropIndex
DROP INDEX "Task_moduleId_order_key";

-- DropIndex
DROP INDEX "InterviewSession_moduleId_idx";

-- DropIndex
DROP INDEX "FeedbackItem_skillId_idx";

-- DropIndex
DROP INDEX "Resume_targetRoleId_idx";

-- DropIndex
DROP INDEX "Resume_targetJobDescId_idx";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "plan" "Plan" NOT NULL DEFAULT 'FREE';

-- AlterTable
ALTER TABLE "UserSkill" DROP COLUMN "skillId",
ADD COLUMN     "key" TEXT NOT NULL,
ADD COLUMN     "name" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Goal" DROP COLUMN "roleId",
ADD COLUMN     "hoursPerWeek" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "targetDate" DATE,
ADD COLUMN     "targetRole" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "Task" DROP COLUMN "contentId",
DROP COLUMN "moduleId",
ADD COLUMN     "content" JSONB,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "libraryUnitId" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "roadmapItemId" TEXT NOT NULL,
ADD COLUMN     "type" "TaskType" NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'TODO';

-- AlterTable
ALTER TABLE "InterviewSession" DROP COLUMN "moduleId",
ADD COLUMN     "roadmapItemId" TEXT;

-- AlterTable
ALTER TABLE "FeedbackItem" DROP COLUMN "skillId",
ADD COLUMN     "skillName" TEXT;

-- AlterTable
ALTER TABLE "Resume" DROP COLUMN "targetJobDescId",
DROP COLUMN "targetRoleId",
ADD COLUMN     "goalId" TEXT;

-- DropTable
DROP TABLE "Domain";

-- DropTable
DROP TABLE "Role";

-- DropTable
DROP TABLE "Skill";

-- DropTable
DROP TABLE "SkillPrerequisite";

-- DropTable
DROP TABLE "RoleSkill";

-- DropTable
DROP TABLE "Assessment";

-- DropTable
DROP TABLE "JobDescriptionSkill";

-- DropTable
DROP TABLE "LearningPath";

-- DropTable
DROP TABLE "PathModule";

-- DropTable
DROP TABLE "TaskContent";

-- DropTable
DROP TABLE "InterviewQuestionBank";

-- DropEnum
DROP TYPE "ContentSource";

-- DropEnum
DROP TYPE "ReviewStatus";

-- DropEnum
DROP TYPE "PathStatus";

-- DropEnum
DROP TYPE "ModuleStatus";

-- CreateTable
CREATE TABLE "LibraryModule" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "level" "ModuleLevel" NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "parentId" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "outline" JSONB NOT NULL,
    "status" "ContentStatus" NOT NULL DEFAULT 'OUTLINE',
    "promptVer" TEXT NOT NULL,
    "embedding" vector(1536),
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryUnit" (
    "id" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "type" "UnitType" NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "content" JSONB,
    "status" "ContentStatus" NOT NULL DEFAULT 'OUTLINE',
    "promptVer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Roadmap" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "status" "RoadmapStatus" NOT NULL DEFAULT 'PLANNING',
    "assessment" JSONB,
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "promptVer" TEXT NOT NULL,
    "rebuiltFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "Roadmap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoadmapItem" (
    "id" TEXT NOT NULL,
    "roadmapId" TEXT NOT NULL,
    "libraryModuleId" TEXT NOT NULL,
    "phase" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "why" TEXT NOT NULL,
    "focus" JSONB,
    "estHours" DOUBLE PRECISION,
    "dependsOn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "optional" BOOLEAN NOT NULL DEFAULT false,
    "status" "ItemStatus" NOT NULL DEFAULT 'LOCKED',
    "addedBy" TEXT NOT NULL DEFAULT 'plan',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "RoadmapItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "CreditKind" NOT NULL,
    "status" "CreditStatus" NOT NULL DEFAULT 'RESERVED',
    "refId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "refundReason" "RefundReason",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),

    CONSTRAINT "CreditUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LibraryModule_slug_key" ON "LibraryModule"("slug");

-- CreateIndex
CREATE INDEX "LibraryModule_parentId_idx" ON "LibraryModule"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryUnit_moduleId_order_key" ON "LibraryUnit"("moduleId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Roadmap_rebuiltFromId_key" ON "Roadmap"("rebuiltFromId");

-- CreateIndex
CREATE INDEX "Roadmap_userId_status_idx" ON "Roadmap"("userId", "status");

-- CreateIndex
CREATE INDEX "Roadmap_goalId_userId_idx" ON "Roadmap"("goalId", "userId");

-- CreateIndex
CREATE INDEX "RoadmapItem_libraryModuleId_idx" ON "RoadmapItem"("libraryModuleId");

-- CreateIndex
CREATE UNIQUE INDEX "RoadmapItem_roadmapId_order_key" ON "RoadmapItem"("roadmapId", "order");

-- CreateIndex
CREATE INDEX "CreditUse_userId_kind_periodStart_idx" ON "CreditUse"("userId", "kind", "periodStart");

-- CreateIndex
CREATE INDEX "CreditUse_status_createdAt_idx" ON "CreditUse"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CreditUse_kind_refId_key" ON "CreditUse"("kind", "refId");

-- CreateIndex
CREATE UNIQUE INDEX "UserSkill_userId_key_key" ON "UserSkill"("userId", "key");

-- CreateIndex
CREATE INDEX "Task_libraryUnitId_idx" ON "Task"("libraryUnitId");

-- CreateIndex
CREATE UNIQUE INDEX "Task_roadmapItemId_order_key" ON "Task"("roadmapItemId", "order");

-- CreateIndex
CREATE INDEX "InterviewSession_roadmapItemId_idx" ON "InterviewSession"("roadmapItemId");

-- CreateIndex
CREATE INDEX "Resume_goalId_idx" ON "Resume"("goalId");

-- AddForeignKey
ALTER TABLE "LibraryModule" ADD CONSTRAINT "LibraryModule_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LibraryModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryUnit" ADD CONSTRAINT "LibraryUnit_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "LibraryModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_goalId_userId_fkey" FOREIGN KEY ("goalId", "userId") REFERENCES "Goal"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roadmap" ADD CONSTRAINT "Roadmap_rebuiltFromId_fkey" FOREIGN KEY ("rebuiltFromId") REFERENCES "Roadmap"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapItem" ADD CONSTRAINT "RoadmapItem_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "Roadmap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoadmapItem" ADD CONSTRAINT "RoadmapItem_libraryModuleId_fkey" FOREIGN KEY ("libraryModuleId") REFERENCES "LibraryModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_roadmapItemId_fkey" FOREIGN KEY ("roadmapItemId") REFERENCES "RoadmapItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_libraryUnitId_fkey" FOREIGN KEY ("libraryUnitId") REFERENCES "LibraryUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditUse" ADD CONSTRAINT "CreditUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewSession" ADD CONSTRAINT "InterviewSession_roadmapItemId_fkey" FOREIGN KEY ("roadmapItemId") REFERENCES "RoadmapItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
