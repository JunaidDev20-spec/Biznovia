import prisma from "../lib/prisma.js";
import { signToken } from "../lib/jwt.js";
import { hashPassword } from "../lib/password.js";

/**
 * Deterministic email for test-created users.  Login is email-based,
 * so every user created in tests is provisioned with
 * `<username>@test.example` and logged in with the same address.
 */
export function emailFor(username: string): string {
  return `${username}@test.example`;
}

export async function createRosterLinkedStudent(
  schoolId: string,
  name: string,
  username: string,
  options: { teamId?: string; password?: string } = {},
) {
  const password = options.password ?? "student123";
  const email = emailFor(username);
  const studentCode = `TEST-${username}`.slice(0, 64);

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        schoolId,
        name,
        username,
        email,
        passwordHash: hashPassword(password),
        role: "STUDENT",
      },
      select: { id: true, name: true, username: true, email: true, schoolId: true },
    });

    const roster = await tx.institutionStudent.create({
      data: {
        schoolId,
        studentCode,
        studentCodeKey: studentCode.toLowerCase(),
        fullName: name,
        classGrade: "Test",
        email,
        userId: user.id,
      },
      select: { id: true },
    });

    if (options.teamId) {
      const team = await tx.team.findUnique({
        where: { id_schoolId: { id: options.teamId, schoolId } },
        select: { cohortId: true },
      });
      if (!team) throw new Error("Test team does not belong to the requested school");
      await tx.teamMember.create({
        data: {
          schoolId,
          cohortId: team.cohortId,
          teamId: options.teamId,
          userId: user.id,
        },
      });
    }

    return { user, roster };
  });

  return {
    ...result,
    password,
    token: signToken({
      userId: result.user.id,
      schoolId,
      role: "STUDENT",
      username,
    }),
  };
}


/**
 * Creates a second school and users for tenant-isolation tests.
 * Returns everything the tests need.  Call cleanup() in afterAll.
 */
export async function createSecondSchool() {
  const school = await prisma.school.create({
    data: {
      name: "Test School B",
      slug: "test-school-b-" + Date.now(),
    },
    select: { id: true, slug: true, name: true },
  });

  const teacherUsername = "teacher-b-" + Date.now();
  const teacher = await prisma.user.create({
    data: {
      schoolId: school.id,
      name: "Teacher B",
      username: teacherUsername,
      email: emailFor(teacherUsername),
      passwordHash: hashPassword("teacherB123"),
      role: "TEACHER",
    },
    select: { id: true, username: true, email: true, schoolId: true },
  });

  const suspendedUsername = "suspended-" + Date.now();
  const suspendedStudent = await prisma.user.create({
    data: {
      schoolId: school.id,
      name: "Suspended Student",
      username: suspendedUsername,
      email: emailFor(suspendedUsername),
      passwordHash: hashPassword("suspended123"),
      role: "STUDENT",
      status: "SUSPENDED",
    },
    select: { id: true, username: true, email: true },
  });

  return { school, teacher, suspendedStudent };
}

/**
 * Create an ADMIN user inside an existing test school.
 * Useful when a test school created by `createSecondSchool()` needs to
 * manage Cohorts/Teams or assign teachers to Enterprise Programs.
 */
export async function createSchoolAdmin(schoolId: string, label = "admin") {
  const slug = label.replace(/[^a-z0-9]/gi, "").toLowerCase() || "admin";
  const username = `${slug}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const password = "adminTest123";
  const admin = await prisma.user.create({
    data: {
      schoolId,
      name: `Test Admin ${label}`,
      username,
      email: emailFor(username),
      passwordHash: hashPassword(password),
      role: "ADMIN",
    },
    select: { id: true, username: true, email: true, schoolId: true },
  });
  return { ...admin, password };
}

/**
 * Create an isolated AcademicYear, ACTIVE EnterpriseProgram, and
 * TeacherProgramAssignment inside one school so a test teacher is
 * legitimately scoped to that program.
 *
 * Uses non-overlapping historical/future dates? Note: AcademicYear dates
 * are only checked for overlap on the HTTP route, while the DB enforces
 * `AcademicYear_one_active_per_school` — so we create the year as UPCOMING
 * whenever an ACTIVE year already exists for the school.
 */
export async function createAssignedProgram(
  schoolId: string,
  teacherId: string,
  assignedById: string,
  label = "Test Program",
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const hasActiveYear = await prisma.academicYear.findFirst({
    where: { schoolId, status: "ACTIVE" },
    select: { id: true },
  });
  const startDate = new Date("2026-01-01T00:00:00.000Z");
  const endDate = new Date("2026-12-31T23:59:59.000Z");

  const academicYear = await prisma.academicYear.create({
    data: {
      schoolId,
      name: `${label} Year ${suffix}`,
      startDate,
      endDate,
      status: hasActiveYear ? "UPCOMING" : "ACTIVE",
    },
    select: { id: true, name: true, status: true },
  });

  const program = await prisma.enterpriseProgram.create({
    data: {
      schoolId,
      academicYearId: academicYear.id,
      name: `${label} ${suffix}`,
      startDate,
      endDate,
      status: "ACTIVE",
    },
    select: { id: true, name: true, academicYearId: true, status: true },
  });

  const assignment = await prisma.teacherProgramAssignment.create({
    data: {
      schoolId,
      programId: program.id,
      teacherId,
      assignedById,
    },
    select: { id: true, programId: true, teacherId: true },
  });

  return { academicYear, program, assignment };
}

/**
 * Attach a legacy (plan-less) test business to an AcademicYear and
 * EnterpriseProgram so an assigned teacher legitimately owns it.
 */
export async function assignBusinessToProgram(
  schoolId: string,
  businessId: string,
  academicYearId: string,
  programId: string,
) {
  await prisma.business.update({
    where: { id_schoolId: { id: businessId, schoolId } },
    data: { academicYearId, enterpriseProgramId: programId },
  });
}

/**
 * Clean up test program/year/assignment fixtures created in the shared demo
 * school (after businesses referencing them are deleted or unlinked).
 */
export async function cleanupAssignedProgram(schoolId: string, academicYearId: string, programId: string) {
  await prisma.business.updateMany({
    where: { schoolId, OR: [{ enterpriseProgramId: programId }, { academicYearId }] },
    data: { enterpriseProgramId: null, academicYearId: null },
  }).catch(() => {});
  await prisma.teacherProgramAssignment.deleteMany({ where: { schoolId, programId } }).catch(() => {});
  await prisma.programEnrollment.deleteMany({ where: { schoolId, programId } }).catch(() => {});
  await prisma.enterpriseProgram.deleteMany({ where: { id: programId, schoolId } }).catch(() => {});
  await prisma.academicYear.deleteMany({ where: { id: academicYearId, schoolId } }).catch(() => {});
}

export async function cleanupSecondSchool(schoolId: string) {
  // Delete in dependency order to satisfy FK constraints.
  await prisma.auditLog.deleteMany({ where: { schoolId } });
  await prisma.teacherInvitation.deleteMany({ where: { schoolId } });
  await prisma.guardianConsentEvent.deleteMany({ where: { schoolId } });
  await prisma.guardianConsent.deleteMany({ where: { schoolId } });
  await prisma.businessPlan.deleteMany({ where: { schoolId } });
  await prisma.ideaReviewHistory.deleteMany({ where: { schoolId } });
  await prisma.ideaSubmission.deleteMany({ where: { schoolId } });
  await prisma.programInvitation.deleteMany({ where: { schoolId } });
  await prisma.programEnrollment.deleteMany({ where: { schoolId } });
  await prisma.teacherProgramAssignment.deleteMany({ where: { schoolId } });
  await prisma.reversalRequest.deleteMany({ where: { schoolId } });
  await prisma.expense.deleteMany({ where: { schoolId } });
  await prisma.saleItem.deleteMany({ where: { schoolId } });
  await prisma.sale.deleteMany({ where: { schoolId } });
  await prisma.inventoryBalance.deleteMany({ where: { schoolId } });
  await prisma.inventoryMovement.deleteMany({ where: { schoolId } });
  await prisma.product.deleteMany({ where: { schoolId } });
  await prisma.businessStatusEvent.deleteMany({ where: { schoolId } });
  await prisma.business.deleteMany({ where: { schoolId } });
  await prisma.studentInvitation.deleteMany({ where: { schoolId } });
  await prisma.teamMember.deleteMany({ where: { schoolId } });
  await prisma.team.deleteMany({ where: { schoolId } });
  await prisma.cohort.deleteMany({ where: { schoolId } });
  await prisma.enterpriseProgram.deleteMany({ where: { schoolId } });
  await prisma.academicYear.deleteMany({ where: { schoolId } });
  await prisma.studentCredentialDelivery.deleteMany({ where: { schoolId } });
  await prisma.institutionStudent.deleteMany({ where: { schoolId } });
  await prisma.user.deleteMany({ where: { schoolId } });
  await prisma.school.delete({ where: { id: schoolId } });
}
