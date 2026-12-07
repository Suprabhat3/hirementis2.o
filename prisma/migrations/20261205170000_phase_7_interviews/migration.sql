ALTER TABLE "InterviewSession"
    ADD COLUMN "durationMin" INTEGER NOT NULL DEFAULT 10,
    ADD COLUMN "focus" TEXT,
    ADD COLUMN "callToken" TEXT,
    ADD COLUMN "callTokenExpiresAt" TIMESTAMP(3),
    ADD COLUMN "connectAttempts" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "questionIndex" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "endedReason" TEXT,
    ADD COLUMN "connectedSec" INTEGER,
    ADD COLUMN "failureReason" TEXT;

ALTER TABLE "InterviewSession" ALTER COLUMN "durationMin" DROP DEFAULT;
CREATE UNIQUE INDEX "InterviewSession_callToken_key" ON "InterviewSession"("callToken");
-- Not expressible in schema.prisma: one open interview per user.
CREATE UNIQUE INDEX "InterviewSession_one_open_per_user"
    ON "InterviewSession"("userId")
    WHERE "status" IN ('PLANNING', 'READY', 'IN_PROGRESS');

CREATE TABLE "InterviewToolResult" (
    "sessionId" TEXT NOT NULL,
    "toolCallId" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    CONSTRAINT "InterviewToolResult_pkey" PRIMARY KEY ("sessionId", "toolCallId"),
    CONSTRAINT "InterviewToolResult_sessionId_fkey" FOREIGN KEY ("sessionId")
        REFERENCES "InterviewSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
