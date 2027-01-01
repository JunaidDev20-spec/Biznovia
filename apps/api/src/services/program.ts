import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict, badRequest } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import type { Prisma, EnterpriseProgramStatus } from "@prisma/client";

function assertDateOrder(startDate: Date, endDate: Date) {
  if (endDate < startDate) {
    throw badRequest("End date must be on or after start date");
  }
}

export async function createProgram(
  schoolId: string,
  actorId: string,
  data: {
    academicYearId: string;
    name: string;
    description?: string;
    objectives?: string;
    eligibility?: string;
    startDate: string;
    endDate: string;
    participationRules?: string;
    schoolPolicy?: string;
    requireGuardianConsent: boolean;
  },
  options?: { assignCreatorAsTeacher?: boolean },
) {
  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);
  assertDateOrder(startDate, endDate);

  const year = await prisma.academicYear.findUnique({
    where: { id_schoolId: { id: data.academicYearId, schoolId } },
    select: { id: true, startDate: true, endDate: true, status: true },
  });
  if (!year) throw notFound("Academic year not found");
  if (year.status === "COMPLETED") {
    throw conflict("Cannot create a program in a completed academic year");
  }
  if (startDate < year.startDate || endDate > year.endDate) {
    throw badRequest("Program dates must fall within the academic year");
  }

  const existing = await prisma.enterpriseProgram.findUnique({
    where: {
      schoolId_academicYearId_name: {
        schoolId,
        academicYearId: data.academicYearId,
        name: data.name,
      },
    },
    select: { id: true },
  });
  if (existing) throw conflict("A program with this name already exists in this academic year");

  return prisma.$transaction(async (tx) => {
    const program = await tx.enterpriseProgram.create({
      data: {
        schoolId,
        academicYearId: data.academicYearId,
        name: data.name,
        description: data.description ?? null,
        objectives: data.objectives ?? null,
        eligibility: data.eligibility ?? null,
        startDate,
        endDate,
        participationRules: data.participationRules ?? null,
        schoolPolicy: data.schoolPolicy ?? null,
        requireGuardianConsent: data.requireGuardianConsent,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: program.id,
      metadata: { name: program.name, academicYearId: program.academicYearId, status: program.status },
    });
    if (options?.assignCreatorAsTeacher) {
      const assignment = await tx.teacherProgramAssignment.create({
        data: {
          schoolId,
          programId: program.id,
          teacherId: actorId,
          assignedById: actorId,
        },
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId,
        action: "CREATE",
        entityType: "TEACHER_PROGRAM_ASSIGNMENT",
        entityId: assignment.id,
        metadata: { programId: program.id, teacherId: actorId, event: "SELF_CREATED_PROGRAM" },
      });
    }
    return program;
  });
}

export async function getPrograms(schoolId: string, role: string, userId: string) {
  if (role === "ADMIN") {
    return prisma.enterpriseProgram.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
      include: {
        academicYear: { select: { id: true, name: true, status: true } },
        _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
      },
    });
  }

  if (role === "TEACHER") {
    const assignments = await prisma.teacherProgramAssignment.findMany({
      where: { schoolId, teacherId: userId },
      select: { programId: true },
    });
    return prisma.enterpriseProgram.findMany({
      where: { schoolId, id: { in: assignments.map((a) => a.programId) } },
      orderBy: { createdAt: "desc" },
      include: {
        academicYear: { select: { id: true, name: true, status: true } },
        _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
      },
    });
  }

  const enrollments = await prisma.programEnrollment.findMany({
    where: { schoolId, studentId: userId, status: "ACTIVE" },
    select: { programId: true },
  });
  const programIds = enrollments.map((e) => e.programId);
  return prisma.enterpriseProgram.findMany({
    where: {
      schoolId,
      id: { in: programIds },
    },
    orderBy: { createdAt: "desc" },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
    },
  });
}

export async function getProgram(
  schoolId: string,
  id: string,
  role: string,
  userId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { teacherAssignments: true, enrollments: true, businessPlans: true } },
    },
  });
  if (!program) throw notFound("Program not found");

  if (role === "ADMIN") return program;
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: id, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
    return program;
  }

  const enrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId: id, studentId: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) {
    throw forbidden("You do not have access to this program");
  }
  return program;
}

export async function updateProgram(
  schoolId: string,
  actorId: string,
  id: string,
  data: {
    name?: string;
    description?: string;
    objectives?: string;
    eligibility?: string;
    startDate?: string;
    endDate?: string;
    participationRules?: string;
    schoolPolicy?: string;
    requireGuardianConsent?: boolean;
  },
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: { academicYear: { select: { startDate: true, endDate: true } } },
  });
  if (!program) throw notFound("Program not found");
  if (program.status === "ARCHIVED") throw conflict("Archived programs cannot be edited");
  if (data.name && data.name !== program.name) {
    const duplicate = await prisma.enterpriseProgram.findUnique({
      where: {
        schoolId_academicYearId_name: {
          schoolId,
          academicYearId: program.academicYearId,
          name: data.name,
        },
      },
      select: { id: true },
    });
    if (duplicate) throw conflict("A program with this name already exists in this academic year");
  }

  const startDate = data.startDate ? new Date(data.startDate) : program.startDate;
  const endDate = data.endDate ? new Date(data.endDate) : program.endDate;
  assertDateOrder(startDate, endDate);
  if (startDate < program.academicYear.startDate || endDate > program.academicYear.endDate) {
    throw badRequest("Program dates must fall within the academic year");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.enterpriseProgram.update({
      where: { id_schoolId: { id, schoolId } },
      data: {
        name: data.name ?? program.name,
        description: data.description ?? program.description,
        objectives: data.objectives ?? program.objectives,
        eligibility: data.eligibility ?? program.eligibility,
        startDate,
        endDate,
        participationRules: data.participationRules ?? program.participationRules,
        schoolPolicy: data.schoolPolicy ?? program.schoolPolicy,
        requireGuardianConsent: data.requireGuardianConsent ?? program.requireGuardianConsent,
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: id,
      metadata: { name: updated.name, status: updated.status },
    });
    return updated;
  });
}

export async function updateProgramStatus(
  schoolId: string,
  actorId: string,
  id: string,
  status: EnterpriseProgramStatus,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id, schoolId } },
  });
  if (!program) throw notFound("Program not found");

  const allowed: Record<EnterpriseProgramStatus, EnterpriseProgramStatus[]> = {
    DRAFT: ["ACTIVE", "ARCHIVED"],
    ACTIVE: ["DRAFT", "COMPLETED", "ARCHIVED"],
    COMPLETED: ["ARCHIVED"],
    ARCHIVED: [],
  };
  if (program.status === status) return program;
  if (!allowed[program.status].includes(status)) {
    throw conflict(`Cannot move a ${program.status} program to ${status}`);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.enterpriseProgram.update({
      where: { id_schoolId: { id, schoolId } },
      data: { status },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "ENTERPRISE_PROGRAM",
      entityId: id,
      metadata: { event: "STATUS_CHANGED", previousStatus: program.status, status },
    });
    return updated;
  });
}

export async function listTeachers(schoolId: string) {
  return prisma.user.findMany({
    where: { schoolId, role: "TEACHER", status: "ACTIVE" },
    select: { id: true, name: true, username: true },
    orderBy: { name: "asc" },
  });
}

export async function listAssignments(schoolId: string, programId: string) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true },
  });
  if (!program) throw notFound("Program not found");
  return prisma.teacherProgramAssignment.findMany({
    where: { schoolId, programId },
    include: {
      teacher: { select: { id: true, name: true, username: true, role: true, status: true } },
      assignedBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function assignTeacher(
  schoolId: string,
  actorId: string,
  programId: string,
  teacherId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (program.status === "ARCHIVED") throw conflict("Archived programs cannot be changed");

  const teacher = await prisma.user.findUnique({
    where: { id_schoolId: { id: teacherId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!teacher) throw notFound("Teacher not found");
  if (teacher.role !== "TEACHER") throw badRequest("Only teachers can be assigned to programs");
  if (teacher.status !== "ACTIVE") throw conflict("This teacher is not active");

  const existing = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (existing) throw conflict("Teacher is already assigned to this program");

  return prisma.$transaction(async (tx) => {
    const assignment = await tx.teacherProgramAssignment.create({
      data: { schoolId, programId, teacherId, assignedById: actorId },
      include: { teacher: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "TEACHER_PROGRAM_ASSIGNMENT",
      entityId: assignment.id,
      metadata: { programId, teacherId },
    });
    return assignment;
  });
}

export async function unassignTeacher(
  schoolId: string,
  actorId: string,
  programId: string,
  teacherId: string,
) {
  const assignment = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (!assignment) throw notFound("Assignment not found");

  return prisma.$transaction(async (tx) => {
    await tx.teacherProgramAssignment.delete({
      where: { id_schoolId: { id: assignment.id, schoolId } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "DELETE",
      entityType: "TEACHER_PROGRAM_ASSIGNMENT",
      entityId: assignment.id,
      metadata: { programId, teacherId },
    });
    return { id: assignment.id, programId, teacherId };
  });
}

export async function listStudents(schoolId: string) {
  return prisma.user.findMany({
    where: {
      schoolId,
      role: "STUDENT",
      status: "ACTIVE",
      institutionStudent: { is: { status: "ACTIVE" } },
    },
    select: { id: true, name: true, username: true },
    orderBy: { name: "asc" },
  });
}

export async function listEnrollments(schoolId: string, programId: string) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true },
  });
  if (!program) throw notFound("Program not found");
  return prisma.programEnrollment.findMany({
    where: { schoolId, programId },
    include: {
      student: { select: { id: true, name: true, username: true, role: true } },
      enrolledBy: { select: { id: true, name: true, username: true } },
      withdrawnBy: { select: { id: true, name: true, username: true } },
    },
    orderBy: { enrolledAt: "desc" },
  });
}

export async function enrollStudent(
  schoolId: string,
  actorId: string,
  programId: string,
  studentId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (program.status !== "ACTIVE") {
    throw conflict("Only active programs accept enrollments");
  }

  const student = await prisma.user.findUnique({
    where: { id_schoolId: { id: studentId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!student) throw notFound("Student not found");
  if (student.role !== "STUDENT") throw badRequest("Only students can be enrolled");
  if (student.status !== "ACTIVE") throw conflict("This student is not active");

  const rosterRecord = await prisma.institutionStudent.findFirst({
    where: { schoolId, userId: studentId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!rosterRecord) {
    throw forbidden("Student must have an active institution roster record before enrollment");
  }

  const existingEnrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId, studentId },
    select: { id: true },
  });
  if (existingEnrollment) throw conflict("Student already has an enrollment record for this program");

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.programEnrollment.create({
      data: { schoolId, programId, studentId, enrolledById: actorId, status: "ACTIVE" },
      include: { student: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "PROGRAM_ENROLLMENT",
      entityId: enrollment.id,
      metadata: { programId, studentId, status: "ACTIVE" },
    });
    return enrollment;
  });
}

export async function withdrawEnrollment(
  schoolId: string,
  actorId: string,
  programId: string,
  enrollmentId: string,
) {
  const enrollment = await prisma.programEnrollment.findFirst({
    where: { id: enrollmentId, schoolId, programId },
    select: { id: true, status: true },
  });
  if (!enrollment) throw notFound("Enrollment not found");
  if (enrollment.status !== "ACTIVE") throw conflict("Enrollment is not active");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.programEnrollment.update({
      where: { id_schoolId: { id: enrollmentId, schoolId } },
      data: { status: "WITHDRAWN", withdrawnAt: new Date(), withdrawnById: actorId },
      include: { student: { select: { id: true, name: true, username: true } } },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "PROGRAM_ENROLLMENT",
      entityId: enrollmentId,
      metadata: { programId, event: "WITHDRAWN", status: "WITHDRAWN" },
    });
    return updated;
  });
}

export async function assertProgramAccess(
  schoolId: string,
  role: string,
  userId: string,
  programId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");
  if (role === "ADMIN") return program;
  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) throw forbidden("You are not assigned to this program");
    return program;
  }
  const enrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId, studentId: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) throw forbidden("You are not enrolled in this program");
  return program;
}

export async function getTeacherProgramReport(
  schoolId: string,
  role: string,
  userId: string,
) {
  let programFilter: { id: { in: string[] } } | Record<string, never> = {};
  if (role === "TEACHER") {
    const assignments = await prisma.teacherProgramAssignment.findMany({
      where: { schoolId, teacherId: userId },
      select: { programId: true },
    });
    const ids = assignments.map((a) => a.programId);
    if (ids.length === 0) return [];
    programFilter = { id: { in: ids } };
  }

  const programs = await prisma.enterpriseProgram.findMany({
    where: { schoolId, ...programFilter },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      academicYear: { select: { id: true, name: true } },
      enrollments: { where: { status: "ACTIVE" }, select: { id: true } },
      ideaSubmissions: {
        where: { status: { not: "DRAFT" } },
        select: { status: true },
      },
      businessPlans: { select: { status: true } },
      cohorts: {
        select: {
          id: true,
          _count: { select: { teams: true } },
        },
      },
    },
  });

  return programs.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    academicYear: p.academicYear,
    enrolledStudents: p.enrollments.length,
    ideas: {
      total: p.ideaSubmissions.length,
      pending: p.ideaSubmissions.filter((i) => i.status === "SUBMITTED" || i.status === "UNDER_REVIEW").length,
      approved: p.ideaSubmissions.filter((i) => i.status === "APPROVED").length,
      revisionRequested: p.ideaSubmissions.filter((i) => i.status === "REVISION_REQUESTED").length,
      rejected: p.ideaSubmissions.filter((i) => i.status === "REJECTED").length,
    },
    businessPlans: {
      total: p.businessPlans.length,
      submitted: p.businessPlans.filter((b) => b.status === "SUBMITTED").length,
      approved: p.businessPlans.filter((b) => b.status === "APPROVED").length,
    },
    cohorts: p.cohorts.length,
    teams: p.cohorts.reduce((sum, c) => sum + c._count.teams, 0),
  }));
}

export async function assertStudentActiveEnrollment(
  tx: Prisma.TransactionClient,
  schoolId: string,
  programId: string,
  studentId: string,
) {
  const enrollment = await tx.programEnrollment.findFirst({
    where: { schoolId, programId, studentId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) throw forbidden("You must be actively enrolled in this program");
  return enrollment;
}

export async function assertTeacherAssignedToProgram(
  schoolId: string,
  teacherId: string,
  programId: string,
) {
  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, status: true },
  });
  if (!program) throw notFound("Program not found");

  const assignment = await prisma.teacherProgramAssignment.findUnique({
    where: { programId_teacherId: { programId, teacherId } },
    select: { id: true },
  });
  if (!assignment) throw forbidden("You are not assigned to this program");
  return program;
}

function mapStudentPublishedProgram<
  T extends {
    enrollments: Array<{
      id: string;
      status: string;
      enrolledAt: Date;
      withdrawnAt: Date | null;
    }>;
  },
>(program: T) {
  const { enrollments, ...rest } = program;
  const enrollment = enrollments[0] ?? null;
  return {
    ...rest,
    enrollment,
    isSelected: enrollment?.status === "ACTIVE",
  };
}

export async function listPublishedProgramsForStudent(
  schoolId: string,
  studentId: string,
) {
  const programs = await prisma.enterpriseProgram.findMany({
    where: { schoolId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { enrollments: true } },
      enrollments: {
        where: { schoolId, studentId },
        select: { id: true, status: true, enrolledAt: true, withdrawnAt: true },
        take: 1,
      },
    },
  });
  return programs.map(mapStudentPublishedProgram);
}

export async function getPublishedProgramForStudent(
  schoolId: string,
  studentId: string,
  programId: string,
) {
  const program = await prisma.enterpriseProgram.findFirst({
    where: { id: programId, schoolId, status: "ACTIVE" },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      _count: { select: { enrollments: true } },
      enrollments: {
        where: { schoolId, studentId },
        select: { id: true, status: true, enrolledAt: true, withdrawnAt: true },
        take: 1,
      },
    },
  });
  if (!program) throw notFound("Program not found");
  return mapStudentPublishedProgram(program);
}

export async function selectProgramForStudent(
  schoolId: string,
  studentId: string,
  programId: string,
) {
  const student = await prisma.user.findUnique({
    where: { id_schoolId: { id: studentId, schoolId } },
    select: { id: true, role: true, status: true },
  });
  if (!student || student.role !== "STUDENT") {
    throw forbidden("Only students can select programs");
  }
  if (student.status !== "ACTIVE") {
    throw conflict("Your student account is not active");
  }

  const program = await prisma.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true, name: true, status: true },
  });
  if (!program || program.status === "DRAFT") {
    throw notFound("Program not found");
  }
  if (program.status !== "ACTIVE") {
    throw conflict("Only published active programs can be selected");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.programEnrollment.findFirst({
        where: { schoolId, programId, studentId },
        select: { id: true, status: true },
      });

      if (existing) {
        if (existing.status === "ACTIVE") {
          throw conflict("You have already selected this program");
        }
        if (existing.status === "COMPLETED") {
          throw conflict("You have already completed this program");
        }
        const reactivated = await tx.programEnrollment.update({
          where: { id_schoolId: { id: existing.id, schoolId } },
          data: {
            status: "ACTIVE",
            enrolledById: studentId,
            enrolledAt: new Date(),
            withdrawnAt: null,
            withdrawnById: null,
          },
        });
        await writeAuditTx(tx, {
          schoolId,
          actorId: studentId,
          action: "UPDATE",
          entityType: "PROGRAM_ENROLLMENT",
          entityId: reactivated.id,
          metadata: { programId, studentId, event: "SELF_SELECTED", status: "ACTIVE" },
        });
        return reactivated;
      }

      const enrollment = await tx.programEnrollment.create({
        data: {
          schoolId,
          programId,
          studentId,
          enrolledById: studentId,
          status: "ACTIVE",
        },
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId: studentId,
        action: "CREATE",
        entityType: "PROGRAM_ENROLLMENT",
        entityId: enrollment.id,
        metadata: { programId, studentId, event: "SELF_SELECTED", status: "ACTIVE" },
      });
      return enrollment;
    });
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      throw conflict("You have already selected this program");
    }
    throw err;
  }
}