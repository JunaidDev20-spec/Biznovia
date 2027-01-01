-- CreateEnum
CREATE TYPE "IdeaSubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'REVISION_REQUESTED');

-- AlterTable
ALTER TABLE "EnterpriseProgram"
ADD COLUMN "objectives" TEXT,
ADD COLUMN "eligibility" TEXT;

-- CreateTable
CREATE TABLE "IdeaSubmission" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "programId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "problemStatement" TEXT NOT NULL,
    "proposedSolution" TEXT NOT NULL,
    "innovationDescription" TEXT NOT NULL,
    "expectedImpact" TEXT NOT NULL,
    "supportingInfo" TEXT,
    "status" "IdeaSubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "feedback" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdeaSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IdeaSubmission_schoolId_studentId_idx" ON "IdeaSubmission"("schoolId", "studentId");

-- CreateIndex
CREATE INDEX "IdeaSubmission_schoolId_programId_status_idx" ON "IdeaSubmission"("schoolId", "programId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaSubmission_id_schoolId_key" ON "IdeaSubmission"("id", "schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaSubmission_schoolId_programId_studentId_title_key" ON "IdeaSubmission"("schoolId", "programId", "studentId", "title");

-- AddForeignKey
ALTER TABLE "IdeaSubmission" ADD CONSTRAINT "IdeaSubmission_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaSubmission" ADD CONSTRAINT "IdeaSubmission_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaSubmission" ADD CONSTRAINT "IdeaSubmission_studentId_schoolId_fkey" FOREIGN KEY ("studentId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaSubmission" ADD CONSTRAINT "IdeaSubmission_reviewedById_schoolId_fkey" FOREIGN KEY ("reviewedById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
