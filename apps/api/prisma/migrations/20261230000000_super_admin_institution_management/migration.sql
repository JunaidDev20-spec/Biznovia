-- Super Admin role and institution lifecycle support
ALTER TYPE "UserRole" ADD VALUE 'SUPER_ADMIN';

CREATE TYPE "InstitutionStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

ALTER TABLE "School"
ADD COLUMN "status" "InstitutionStatus" NOT NULL DEFAULT 'ACTIVE';
