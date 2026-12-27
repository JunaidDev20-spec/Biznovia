CREATE TABLE "TeacherInvitation" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID NOT NULL,
    "activatedUserId" UUID,
    "openInvitationKey" TEXT,

    CONSTRAINT "TeacherInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TeacherInvitation_tokenHash_key" ON "TeacherInvitation"("tokenHash");
CREATE UNIQUE INDEX "TeacherInvitation_openInvitationKey_key" ON "TeacherInvitation"("openInvitationKey");
CREATE UNIQUE INDEX "TeacherInvitation_id_schoolId_key" ON "TeacherInvitation"("id", "schoolId");
CREATE UNIQUE INDEX "TeacherInvitation_activatedUserId_schoolId_key" ON "TeacherInvitation"("activatedUserId", "schoolId");
CREATE INDEX "TeacherInvitation_schoolId_expiresAt_idx" ON "TeacherInvitation"("schoolId", "expiresAt");
CREATE INDEX "TeacherInvitation_schoolId_email_idx" ON "TeacherInvitation"("schoolId", "email");

ALTER TABLE "TeacherInvitation" ADD CONSTRAINT "TeacherInvitation_schoolId_fkey"
FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherInvitation" ADD CONSTRAINT "TeacherInvitation_createdById_schoolId_fkey"
FOREIGN KEY ("createdById", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherInvitation" ADD CONSTRAINT "TeacherInvitation_activatedUserId_schoolId_fkey"
FOREIGN KEY ("activatedUserId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
