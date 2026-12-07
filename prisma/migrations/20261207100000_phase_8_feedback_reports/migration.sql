-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "interviewSessionId" TEXT;

-- AlterTable
ALTER TABLE "FeedbackReport" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "error" TEXT,
ADD COLUMN     "followUpItemId" TEXT,
ADD COLUMN     "promptVersion" TEXT,
ADD COLUMN     "retriedAt" TIMESTAMP(3),
ADD COLUMN     "skillScores" JSONB,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "Task_interviewSessionId_idx" ON "Task"("interviewSessionId");

-- CreateIndex
CREATE INDEX "FeedbackReport_status_createdAt_idx" ON "FeedbackReport"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_interviewSessionId_fkey" FOREIGN KEY ("interviewSessionId") REFERENCES "InterviewSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

