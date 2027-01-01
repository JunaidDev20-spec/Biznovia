-- AlterTable
ALTER TABLE "Cohort" ADD COLUMN "programId" UUID;

-- CreateIndex
CREATE INDEX "Cohort_schoolId_programId_idx" ON "Cohort"("schoolId", "programId");

-- AddForeignKey
ALTER TABLE "Cohort" ADD CONSTRAINT "Cohort_programId_schoolId_fkey" FOREIGN KEY ("programId", "schoolId") REFERENCES "EnterpriseProgram"("id", "schoolId") ON DELETE SET NULL ON UPDATE CASCADE;
