-- Prevent duplicate enrollment rows for the same school, program and student.
CREATE UNIQUE INDEX "ProgramEnrollment_schoolId_programId_studentId_key"
ON "ProgramEnrollment"("schoolId", "programId", "studentId");
