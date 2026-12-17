-- Resume builder (docs/RESUME_BUILDER_PLAN.md § 2). The Resume table was unused
-- until now; pdfFileId and version are replaced by ResumeVersion.

-- CreateEnum
CREATE TYPE "ResumeVersionReason" AS ENUM ('CREATED', 'MANUAL', 'BEFORE_AI', 'BEFORE_RESTORE', 'BEFORE_PROFILE_UPDATE', 'EXPORTED');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Resume" DROP COLUMN "pdfFileId",
DROP COLUMN "version",
ADD COLUMN     "ats" JSONB,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "design" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "jobDescriptionId" TEXT,
ADD COLUMN     "profileSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "tailoredFromId" TEXT,
ALTER COLUMN "atsScore" SET DATA TYPE INTEGER;

-- The defaults above only fill rows that already exist; new rows always set both.
ALTER TABLE "Resume" ALTER COLUMN "design" DROP DEFAULT,
ALTER COLUMN "profileSyncedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "ResumeVersion" (
    "id" TEXT NOT NULL,
    "resumeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "reason" "ResumeVersionReason" NOT NULL,
    "label" TEXT,
    "templateKey" TEXT NOT NULL,
    "design" JSONB NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResumeVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResumeVersion_resumeId_number_key" ON "ResumeVersion"("resumeId", "number");

-- CreateIndex
CREATE INDEX "Resume_jobDescriptionId_idx" ON "Resume"("jobDescriptionId");

-- CreateIndex
CREATE INDEX "Resume_tailoredFromId_idx" ON "Resume"("tailoredFromId");

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_jobDescriptionId_fkey" FOREIGN KEY ("jobDescriptionId") REFERENCES "JobDescription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resume" ADD CONSTRAINT "Resume_tailoredFromId_fkey" FOREIGN KEY ("tailoredFromId") REFERENCES "Resume"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResumeVersion" ADD CONSTRAINT "ResumeVersion_resumeId_fkey" FOREIGN KEY ("resumeId") REFERENCES "Resume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

