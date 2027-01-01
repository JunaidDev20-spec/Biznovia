ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "CredentialEmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

CREATE TABLE "StudentCredentialDelivery" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "institutionStudentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "encryptedPassword" TEXT NOT NULL,
    "encryptionIv" TEXT NOT NULL,
    "encryptionTag" TEXT NOT NULL,
    "status" "CredentialEmailStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentCredentialDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudentCredentialDelivery_institutionStudentId_schoolId_key"
ON "StudentCredentialDelivery"("institutionStudentId", "schoolId");
CREATE UNIQUE INDEX "StudentCredentialDelivery_userId_schoolId_key"
ON "StudentCredentialDelivery"("userId", "schoolId");
CREATE INDEX "StudentCredentialDelivery_schoolId_status_idx"
ON "StudentCredentialDelivery"("schoolId", "status");

ALTER TABLE "StudentCredentialDelivery"
ADD CONSTRAINT "StudentCredentialDelivery_schoolId_fkey"
FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentCredentialDelivery"
ADD CONSTRAINT "StudentCredentialDelivery_institutionStudentId_schoolId_fkey"
FOREIGN KEY ("institutionStudentId", "schoolId") REFERENCES "InstitutionStudent"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentCredentialDelivery"
ADD CONSTRAINT "StudentCredentialDelivery_userId_schoolId_fkey"
FOREIGN KEY ("userId", "schoolId") REFERENCES "User"("id", "schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
