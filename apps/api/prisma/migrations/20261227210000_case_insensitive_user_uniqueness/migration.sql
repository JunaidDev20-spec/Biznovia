-- Enforce institution-scoped case-insensitive uniqueness for account identifiers.
-- Existing duplicate audit completed before this migration found no conflicts.
CREATE UNIQUE INDEX "User_schoolId_email_normalized_key"
ON "User" ("schoolId", lower(trim("email")));

CREATE UNIQUE INDEX "User_schoolId_username_normalized_key"
ON "User" ("schoolId", lower(trim("username")));
