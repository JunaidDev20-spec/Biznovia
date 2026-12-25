-- Institutional student roster and roster-linked program invitations.
-- Existing StudentInvitation and open ProgramInvitation rows are unchanged.

CREATE TYPE "InstitutionStudentStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "InstitutionStudent" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "studentCode" TEXT NOT NULL,
    "studentCodeKey" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "classGrade" TEXT NOT NULL,
    "section" TEXT,
    "email" TEXT,
    "status" "InstitutionStudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InstitutionStudent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InstitutionStudent_schoolId_studentCodeKey_key" ON "InstitutionStudent"("schoolId", "studentCodeKey");
CREATE UNIQUE INDEX "InstitutionStudent_id_schoolId_key" ON "InstitutionStudent"("id", "schoolId");
CREATE UNIQUE INDEX "InstitutionStudent_userId_schoolId_key" ON "InstitutionStudent"("userId", "schoolId");
CREATE INDEX "InstitutionStudent_schoolId_status_idx" ON "InstitutionStudent"("schoolId", "status");
CREATE INDEX "InstitutionStudent_schoolId_classGrade_idx" ON "InstitutionStudent"("schoolId", "classGrade");

ALTER TABLE "InstitutionStudent" ADD CONSTRAINT "InstitutionStudent_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InstitutionStudent" ADD CONSTRAINT "InstitutionStudent_userId_schoolId_fkey" FOREIGN KEY ("userId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProgramInvitation" ADD COLUMN "institutionStudentId" UUID;
ALTER TABLE "ProgramInvitation" ADD COLUMN "revokedAt" TIMESTAMP(3);
ALTER TABLE "ProgramInvitation" ADD COLUMN "openAuthorizationKey" TEXT;

CREATE UNIQUE INDEX "ProgramInvitation_openAuthorizationKey_key" ON "ProgramInvitation"("openAuthorizationKey");
CREATE INDEX "ProgramInvitation_schoolId_institutionStudentId_idx" ON "ProgramInvitation"("schoolId", "institutionStudentId");

ALTER TABLE "ProgramInvitation" ADD CONSTRAINT "ProgramInvitation_institutionStudentId_schoolId_fkey" FOREIGN KEY ("institutionStudentId", "schoolId") REFERENCES "InstitutionStudent"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
