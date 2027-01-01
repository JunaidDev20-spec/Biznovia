-- AlterTable
ALTER TABLE "BusinessPlan" ADD COLUMN "ideaSubmissionId" UUID;

-- CreateTable
CREATE TABLE "IdeaReviewHistory" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "ideaSubmissionId" UUID NOT NULL,
    "reviewerId" UUID NOT NULL,
    "previousStatus" "IdeaSubmissionStatus" NOT NULL,
    "newStatus" "IdeaSubmissionStatus" NOT NULL,
    "feedback" TEXT,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdeaReviewHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessPlan_ideaSubmissionId_schoolId_key" ON "BusinessPlan"("ideaSubmissionId", "schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaReviewHistory_id_schoolId_key" ON "IdeaReviewHistory"("id", "schoolId");

-- CreateIndex
CREATE INDEX "IdeaReviewHistory_schoolId_ideaSubmissionId_reviewedAt_idx" ON "IdeaReviewHistory"("schoolId", "ideaSubmissionId", "reviewedAt");

-- AddForeignKey
ALTER TABLE "BusinessPlan" ADD CONSTRAINT "BusinessPlan_ideaSubmissionId_schoolId_fkey" FOREIGN KEY ("ideaSubmissionId", "schoolId") REFERENCES "IdeaSubmission"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaReviewHistory" ADD CONSTRAINT "IdeaReviewHistory_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaReviewHistory" ADD CONSTRAINT "IdeaReviewHistory_ideaSubmissionId_schoolId_fkey" FOREIGN KEY ("ideaSubmissionId", "schoolId") REFERENCES "IdeaSubmission"("id", "schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaReviewHistory" ADD CONSTRAINT "IdeaReviewHistory_reviewerId_schoolId_fkey" FOREIGN KEY ("reviewerId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
