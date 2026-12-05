-- Phase 6: XP ledger, levels, streaks (docs/PHASE_6_PLAN.md § 2).
-- UserStats and XpEvent have never been written to, so they are reshaped in place.


-- CreateEnum
CREATE TYPE "XpReason" AS ENUM ('TASK_COMPLETED', 'FIRST_TRY_BONUS', 'ITEM_COMPLETED', 'STREAK_MILESTONE', 'INTERVIEW_COMPLETED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "streakEmails" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "UserStats" ADD COLUMN     "streakEmailedOn" DATE,
ADD COLUMN     "streakStartedOn" DATE,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "XpEvent" DROP COLUMN "reason",
ADD COLUMN     "reason" "XpReason" NOT NULL,
ALTER COLUMN "refId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "UserStats_lastActiveDate_idx" ON "UserStats"("lastActiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "XpEvent_userId_reason_refId_key" ON "XpEvent"("userId", "reason", "refId");
