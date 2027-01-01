import crypto from "crypto";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";

function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof PrismaClientKnownRequestError && err.code === "P2002";
}

export type InvitationProgress = "PENDING" | "REDEEMED" | "EXPIRED" | "REVOKED";

function invitationStatus(row: {
  redeemedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}): InvitationProgress {
  if (row.revokedAt) return "REVOKED";
  if (row.redeemedAt) return "REDEEMED";
  if (row.expiresAt.getTime() <= Date.now()) return "EXPIRED";
  return "PENDING";
}

const invitationSelect = {
  id: true,
  programId: true,
  cohortId: true,
  teamId: true,
  expiresAt: true,
  redeemedAt: true,
  revokedAt: true,
  createdAt: true,
  program: { select: { id: true, name: true } },
  cohort: { select: { id: true, name: true } },
  team: { select: { id: true, name: true } },
  institutionStudent: {
    select: {
      id: true,
      studentCode: true,
      fullName: true,
      classGrade: true,
      section: true,
      status: true,
      userId: true,
      email: true,
      credentialDelivery: { select: { status: true } },
    },
  },
} satisfies Prisma.ProgramInvitationSelect;

type InvitationRow = Prisma.ProgramInvitationGetPayload<{ select: typeof invitationSelect }>;

function toInvitationView(row: InvitationRow) {
  const student = row.institutionStudent;
  return {
    id: row.id,
    status: invitationStatus(row),
    expiresAt: row.expiresAt,
    redeemedAt: row.redeemedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
    program: row.program,
    cohort: row.cohort,
    team: row.team,
    student: student
      ? {
          id: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          classGrade: student.classGrade,
          section: student.section,
          accountActivated: student.userId !== null,
          hasEmail: Boolean(student.email),
          credentialEmailStatus: student.credentialDelivery?.status ?? null,
        }
      : null,
  };
}

async function assertTeacherProgram(schoolId: string, teacherId: string, programId: string) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, name: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  const assignment = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (!assignment) throw forbidden("You are not assigned to this program");
  return program;
}

export async function assertProvisioningContext(
  schoolId: string,
  teacherId: string,
  programId: string,
  cohortId: string,
  teamId?: string,
) {
  const program = await assertTeacherProgram(schoolId, teacherId, programId);
  if (program.status !== "ACTIVE") throw conflict("Only active programs accept student accounts");

  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: cohortId, schoolId } },
    select: { id: true, name: true },
  });
  if (!cohort) throw notFound("Cohort not found");

  if (teamId) {
    const team = await prisma.team.findUnique({
      where: { id_schoolId: { id: teamId, schoolId } },
      select: { id: true, cohortId: true, name: true },
    });
    if (!team) throw notFound("Team not found");
    if (team.cohortId !== cohortId) throw badRequest("Team does not belong to this cohort");
  }
  return { program, cohort };
}

export async function assertTeacherStudentAccess(
  schoolId: string,
  teacherId: string,
  institutionStudentId: string,
) {
  const roster = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id: institutionStudentId, schoolId } },
    select: { id: true, userId: true },
  });
  if (!roster || !roster.userId) throw notFound("Provisioned student not found");

  const activeEnrollments = await prisma.programEnrollment.findMany({
    where: {
      schoolId,
      studentId: roster.userId,
      status: "ACTIVE",
    },
    select: { programId: true },
  });

  if (activeEnrollments.length > 0) {
    const assigned = await prisma.teacherProgramAssignment.findFirst({
      where: {
        schoolId,
        teacherId,
        programId: { in: activeEnrollments.map((e) => e.programId) },
      },
      select: { id: true },
    });
    if (!assigned) {
      throw forbidden("You are not assigned to a program containing this student");
    }
  }
  return roster;
}

export async function changeStudentPassword(
  schoolId: string,
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  const user = await prisma.user.findUnique({
    where: { id_schoolId: { id: userId, schoolId } },
    select: { id: true, role: true, passwordHash: true, mustChangePassword: true },
  });
  if (!user || user.role !== "STUDENT") throw notFound("Student account not found");
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    throw conflict("Current password is incorrect");
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id_schoolId: { id: userId, schoolId } },
      data: { passwordHash: hashPassword(newPassword), mustChangePassword: false },
    });
    await tx.studentCredentialDelivery.deleteMany({
      where: { schoolId, userId },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId: userId,
      action: "UPDATE",
      entityType: "STUDENT_PASSWORD",
      entityId: userId,
      metadata: { event: "TEMPORARY_PASSWORD_CHANGED" },
    });
  });

  return { mustChangePassword: false, message: "Password changed successfully" };
}

export async function listTeacherRoster(
  schoolId: string,
  filters: { q?: string; classGrade?: string; activation?: "activated" | "pending" },
) {
  const where: Prisma.InstitutionStudentWhereInput = { schoolId, status: "ACTIVE" };
  if (filters.activation === "activated") where.userId = { not: null };
  if (filters.activation === "pending") where.userId = null;
  if (filters.classGrade) where.classGrade = { equals: filters.classGrade, mode: "insensitive" };
  if (filters.q) {
    where.OR = [
      { fullName: { contains: filters.q, mode: "insensitive" } },
      { studentCode: { contains: filters.q, mode: "insensitive" } },
      { classGrade: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  const rows = await prisma.institutionStudent.findMany({
    where,
    select: {
      id: true,
      studentCode: true,
      fullName: true,
      classGrade: true,
      section: true,
      status: true,
      userId: true,
      email: true,
      credentialDelivery: { select: { status: true, failureReason: true } },
    },
    orderBy: [{ classGrade: "asc" }, { fullName: "asc" }],
    take: 500,
  });

  return rows.map((row) => ({
    id: row.id,
    studentCode: row.studentCode,
    fullName: row.fullName,
    classGrade: row.classGrade,
    section: row.section,
    email: row.email,
    status: row.status,
    accountActivated: row.userId !== null,
    hasEmail: Boolean(row.email),
    credentialEmailStatus: row.credentialDelivery?.status ?? null,
    credentialEmailFailureReason: row.credentialDelivery?.failureReason ?? null,
  }));
}

export async function authorizeRosterStudents(
  schoolId: string,
  teacherId: string,
  input: {
    institutionStudentIds: string[];
    programId: string;
    cohortId: string;
    teamId?: string;
    expiresInHours: number;
  },
) {
  const program = await assertTeacherProgram(schoolId, teacherId, input.programId);
  if (program.status !== "ACTIVE") {
    throw conflict("Only active programs accept invitations");
  }

  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: input.cohortId, schoolId } },
    select: { id: true, name: true },
  });
  if (!cohort) throw notFound("Cohort not found");

  if (input.teamId) {
    const team = await prisma.team.findUnique({
      where: { id_schoolId: { id: input.teamId, schoolId } },
      select: { id: true, cohortId: true },
    });
    if (!team) throw notFound("Team not found");
    if (team.cohortId !== input.cohortId) {
      throw badRequest("Team does not belong to this cohort");
    }
  }

  const students = await prisma.institutionStudent.findMany({
    where: { schoolId, id: { in: input.institutionStudentIds } },
    select: { id: true, studentCode: true, fullName: true, status: true, userId: true, schoolId: true },
  });
  if (students.length !== input.institutionStudentIds.length) {
    throw notFound("Student not found");
  }
  for (const student of students) {
    if (student.schoolId !== schoolId) throw notFound("Student not found");
    if (student.status !== "ACTIVE") {
      throw conflict(`${student.studentCode} is not an active roster record`);
    }
    if (student.userId) {
      throw conflict(`${student.studentCode} has already activated an account`);
    }
  }

  const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

  try {
    return await prisma.$transaction(async (tx) => {
      const results = [];
      for (const student of students) {
        await tx.programInvitation.updateMany({
          where: {
            schoolId,
            institutionStudentId: student.id,
            programId: input.programId,
            redeemedAt: null,
            revokedAt: null,
            expiresAt: { lte: new Date() },
          },
          data: { revokedAt: new Date(), openAuthorizationKey: null },
        });

        const open = await tx.programInvitation.findFirst({
          where: {
            schoolId,
            institutionStudentId: student.id,
            programId: input.programId,
            redeemedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: { id: true },
        });
        if (open) {
          throw conflict(`${student.studentCode} already has an open invitation for this program`);
        }

        const token = generateToken();
        const invitation = await tx.programInvitation.create({
          data: {
            schoolId,
            programId: input.programId,
            cohortId: input.cohortId,
            teamId: input.teamId ?? null,
            institutionStudentId: student.id,
            createdById: teacherId,
            tokenHash: hashToken(token),
            expiresAt,
            openAuthorizationKey: `${student.id}:${input.programId}`,
          },
          select: invitationSelect,
        });
        await writeAuditTx(tx, {
          schoolId,
          actorId: teacherId,
          action: "CREATE",
          entityType: "STUDENT_AUTHORIZATION",
          entityId: invitation.id,
          metadata: {
            institutionStudentId: student.id,
            studentCode: student.studentCode,
            programId: input.programId,
            cohortId: input.cohortId,
            teamId: input.teamId ?? null,
            expiresAt: expiresAt.toISOString(),
          },
        });
        results.push({
          invitation: toInvitationView(invitation),
          token,
          registrationPath: `/register/student?token=${token}`,
          student: { id: student.id, studentCode: student.studentCode, fullName: student.fullName },
        });
      }
      return { invitations: results };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict("One of these students already has an open invitation for this program");
    }
    throw err;
  }
}

async function loadTeacherInvitation(schoolId: string, teacherId: string, invitationId: string) {
  const invitation = await prisma.programInvitation.findFirst({
    where: { id: invitationId, schoolId, institutionStudentId: { not: null } },
    select: {
      id: true,
      programId: true,
      institutionStudentId: true,
      redeemedAt: true,
      revokedAt: true,
      expiresAt: true,
    },
  });
  if (!invitation || !invitation.institutionStudentId) throw notFound("Invitation not found");
  await assertTeacherProgram(schoolId, teacherId, invitation.programId);
  return invitation;
}

export async function listStudentAuthorizations(
  schoolId: string,
  teacherId: string,
  status?: InvitationProgress,
) {
  const assignments = await prisma.teacherProgramAssignment.findMany({
    where: { schoolId, teacherId },
    select: { programId: true },
  });
  const rows = await prisma.programInvitation.findMany({
    where: {
      schoolId,
      programId: { in: assignments.map((assignment) => assignment.programId) },
      institutionStudentId: { not: null },
    },
    select: invitationSelect,
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const views = rows.map(toInvitationView);
  return status ? views.filter((row) => row.status === status) : views;
}

export async function revokeStudentAuthorization(
  schoolId: string,
  teacherId: string,
  invitationId: string,
) {
  const invitation = await loadTeacherInvitation(schoolId, teacherId, invitationId);
  if (invitation.redeemedAt) throw conflict("This invitation has already been used");
  if (invitation.revokedAt) throw conflict("This invitation has already been revoked");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.programInvitation.update({
      where: { id: invitation.id },
      data: { revokedAt: new Date(), openAuthorizationKey: null },
      select: invitationSelect,
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId: teacherId,
      action: "UPDATE",
      entityType: "STUDENT_AUTHORIZATION",
      entityId: invitation.id,
      metadata: { event: "REVOKED", institutionStudentId: invitation.institutionStudentId },
    });
    return toInvitationView(updated);
  });
}

export async function resendStudentAuthorization(
  schoolId: string,
  teacherId: string,
  invitationId: string,
  expiresInHours = 168,
) {
  const current = await prisma.programInvitation.findFirst({
    where: { id: invitationId, schoolId, institutionStudentId: { not: null } },
    select: {
      id: true,
      programId: true,
      cohortId: true,
      teamId: true,
      institutionStudentId: true,
      redeemedAt: true,
      revokedAt: true,
    },
  });
  if (!current || !current.institutionStudentId) throw notFound("Invitation not found");
  const program = await assertTeacherProgram(schoolId, teacherId, current.programId);
  if (current.redeemedAt) throw conflict("This invitation has already been used");
  if (program.status !== "ACTIVE") throw conflict("Only active programs accept invitations");

  const student = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id: current.institutionStudentId, schoolId } },
    select: { id: true, studentCode: true, fullName: true, status: true, userId: true },
  });
  if (!student) throw notFound("Student not found");
  if (student.userId) throw conflict("This student has already activated an account");
  if (student.status !== "ACTIVE") throw conflict("This student record is not active");

  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
  const token = generateToken();

  try {
    return await prisma.$transaction(async (tx) => {
      if (!current.revokedAt) {
        await tx.programInvitation.update({
          where: { id: current.id },
          data: { revokedAt: new Date(), openAuthorizationKey: null },
        });
      }
      const invitation = await tx.programInvitation.create({
        data: {
          schoolId,
          programId: current.programId,
          cohortId: current.cohortId,
          teamId: current.teamId,
          institutionStudentId: student.id,
          createdById: teacherId,
          tokenHash: hashToken(token),
          expiresAt,
          openAuthorizationKey: `${student.id}:${current.programId}`,
        },
        select: invitationSelect,
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId: teacherId,
        action: "CREATE",
        entityType: "STUDENT_AUTHORIZATION",
        entityId: invitation.id,
        metadata: {
          event: "RESEND",
          replacesInvitationId: current.id,
          institutionStudentId: student.id,
          programId: current.programId,
        },
      });
      return {
        invitation: toInvitationView(invitation),
        token,
        registrationPath: `/register/student?token=${token}`,
      };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict("This student already has an open invitation for this program");
    }
    throw err;
  }
}

export async function previewRosterInvitation(token: string) {
  const invitation = await prisma.programInvitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      institutionStudentId: true,
      redeemedAt: true,
      revokedAt: true,
      expiresAt: true,
      school: { select: { name: true } },
      program: { select: { name: true, status: true } },
      cohort: { select: { name: true } },
      team: { select: { name: true } },
      schoolId: true,
      institutionStudent: { select: { fullName: true, schoolId: true } },
    },
  });

  if (!invitation || !invitation.institutionStudentId || !invitation.institutionStudent) {
    return { status: "INVALID" as const };
  }
  if (invitation.institutionStudent.schoolId !== invitation.schoolId) {
    return { status: "INVALID" as const };
  }
  if (invitation.revokedAt) {
    return {
      status: "REVOKED" as const,
      schoolName: invitation.school.name,
      programName: invitation.program.name,
    };
  }
  if (invitation.redeemedAt) {
    return {
      status: "REDEEMED" as const,
      schoolName: invitation.school.name,
      programName: invitation.program.name,
    };
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    return {
      status: "EXPIRED" as const,
      schoolName: invitation.school.name,
      programName: invitation.program.name,
      expiresAt: invitation.expiresAt,
    };
  }
  if (invitation.program.status !== "ACTIVE") {
    return {
      status: "PROGRAM_CLOSED" as const,
      schoolName: invitation.school.name,
      programName: invitation.program.name,
    };
  }

  return {
    status: "VALID" as const,
    schoolName: invitation.school.name,
    programName: invitation.program.name,
    cohortName: invitation.cohort.name,
    teamName: invitation.team?.name ?? null,
    studentName: invitation.institutionStudent.fullName,
    expiresAt: invitation.expiresAt,
  };
}

export async function activateRosterStudent(input: {
  invitationToken: string;
  username: string;
  email: string;
  password: string;
}) {
  const tokenHash = hashToken(input.invitationToken);

  try {
    return await prisma.$transaction(async (tx) => {
      const invitation = await tx.programInvitation.findUnique({
        where: { tokenHash },
        include: {
          program: { select: { id: true, status: true } },
          institutionStudent: true,
        },
      });

      if (!invitation || !invitation.institutionStudentId || !invitation.institutionStudent) {
        throw badRequest("Invalid invitation token");
      }
      if (invitation.revokedAt) throw forbidden("This invitation has been revoked");
      if (invitation.redeemedAt) throw conflict("This invitation has already been used");
      if (invitation.expiresAt.getTime() <= Date.now()) throw forbidden("This invitation has expired");
      if (invitation.program.status !== "ACTIVE") {
        throw conflict("This program is not accepting enrollments");
      }

      const roster = invitation.institutionStudent;
      if (roster.schoolId !== invitation.schoolId) {
        throw badRequest("This invitation is not linked to an institutional student record");
      }
      if (roster.status !== "ACTIVE") throw conflict("This student record is not active");
      if (roster.userId) throw conflict("This student record is already linked to an account");

      const normalizedUsername = input.username.trim().toLowerCase();
      const normalizedEmail = input.email.trim().toLowerCase();
      const existingUsername = await tx.user.findMany({
        where: { schoolId: invitation.schoolId, username: { equals: normalizedUsername, mode: "insensitive" } },
        select: { id: true },
        take: 1,
      });
      if (existingUsername.length > 0) throw conflict("Username already taken in this school");

      const existingEmail = await tx.user.findMany({
        where: { schoolId: invitation.schoolId, email: { equals: normalizedEmail, mode: "insensitive" } },
        select: { id: true },
        take: 1,
      });
      if (existingEmail.length > 0) throw conflict("Email already taken in this school");

      const user = await tx.user.create({
        data: {
          schoolId: invitation.schoolId,
          name: roster.fullName,
          username: normalizedUsername,
          email: normalizedEmail,
          passwordHash: hashPassword(input.password),
          role: "STUDENT",
        },
        select: { id: true, name: true, username: true, email: true, role: true, schoolId: true },
      });

      const linked = await tx.institutionStudent.updateMany({
        where: { id: roster.id, schoolId: invitation.schoolId, userId: null },
        data: { userId: user.id },
      });
      if (linked.count !== 1) {
        throw conflict("This student record is already linked to an account");
      }

      const claimed = await tx.programInvitation.updateMany({
        where: {
          id: invitation.id,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { redeemedAt: new Date(), openAuthorizationKey: null },
      });
      if (claimed.count !== 1) {
        throw conflict("This invitation has already been used");
      }

      const enrollment = await tx.programEnrollment.create({
        data: {
          schoolId: invitation.schoolId,
          programId: invitation.programId,
          studentId: user.id,
          enrolledById: invitation.createdById,
          status: "ACTIVE",
        },
      });

      if (invitation.teamId) {
        await tx.teamMember.create({
          data: {
            schoolId: invitation.schoolId,
            cohortId: invitation.cohortId,
            teamId: invitation.teamId,
            userId: user.id,
          },
        });
      }

      await writeAuditTx(tx, {
        schoolId: invitation.schoolId,
        actorId: user.id,
        action: "CREATE",
        entityType: "STUDENT_ACTIVATION",
        entityId: user.id,
        metadata: {
          institutionStudentId: roster.id,
          invitationId: invitation.id,
          programId: invitation.programId,
          enrollmentId: enrollment.id,
        },
      });

      return {
        user,
        schoolId: invitation.schoolId,
        cohortId: invitation.cohortId,
        teamId: invitation.teamId,
        programId: invitation.programId,
        enrollmentId: enrollment.id,
      };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const target = String((err as PrismaClientKnownRequestError).meta?.target ?? "");
      if (target.includes("email")) throw conflict("Email already taken in this school");
      if (target.includes("username")) throw conflict("Username already taken in this school");
      throw conflict("This student record is already linked to an account");
    }
    throw err;
  }
}
