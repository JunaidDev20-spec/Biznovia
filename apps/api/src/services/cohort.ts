import prisma from "../lib/prisma.js";
import { notFound, forbidden, conflict } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";

// ---- Cohorts ----

export async function createCohort(schoolId: string, name: string, startDate?: string, endDate?: string) {
  const existing = await prisma.cohort.findUnique({
    where: { schoolId_name: { schoolId, name } },
  });
  if (existing) throw conflict("A cohort with this name already exists");

  return prisma.cohort.create({
    data: {
      schoolId,
      name,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    },
  });
}

export async function getCohorts(schoolId: string, minimal = false) {
  if (minimal) {
    return prisma.cohort.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        createdAt: true,
        _count: { select: { teams: true, members: true } },
      },
    });
  }

  return prisma.cohort.findMany({
    where: { schoolId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { teams: true, members: true } } },
  });
}

export async function getCohort(schoolId: string, cohortId: string, minimal = false) {
  if (minimal) {
    const cohort = await prisma.cohort.findUnique({
      where: { id_schoolId: { id: cohortId, schoolId } },
      select: { id: true, name: true },
    });
    if (!cohort) throw notFound("Cohort not found");
    return cohort;
  }

  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: cohortId, schoolId } },
    include: { _count: { select: { teams: true, members: true } } },
  });
  if (!cohort) throw notFound("Cohort not found");
  return cohort;
}

// ---- Teams ----

export async function createTeam(schoolId: string, cohortId: string, name: string) {
  // Verify cohort belongs to school
  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: cohortId, schoolId } },
  });
  if (!cohort) throw notFound("Cohort not found");

  // Check duplicate name within cohort
  const existing = await prisma.team.findUnique({
    where: { cohortId_name: { cohortId, name } },
  });
  if (existing) throw conflict("A team with this name already exists in this cohort");

  return prisma.team.create({
    data: { schoolId, cohortId, name },
  });
}

export async function getTeams(schoolId: string, cohortId: string, minimal = false) {
  // Verify cohort belongs to school
  await getCohort(schoolId, cohortId, minimal);
  if (minimal) {
    return prisma.team.findMany({
      where: { schoolId, cohortId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
  }

  return prisma.team.findMany({
    where: { schoolId, cohortId },
    orderBy: { name: "asc" },
    include: { _count: { select: { members: true, businesses: true } } },
  });
}

export async function getTeam(schoolId: string, teamId: string, minimal = false) {
  if (minimal) {
    const team = await prisma.team.findUnique({
      where: { id_schoolId: { id: teamId, schoolId } },
      select: {
        id: true,
        name: true,
        cohort: { select: { name: true } },
      },
    });
    if (!team) throw notFound("Team not found");
    return team;
  }

  const team = await prisma.team.findUnique({
    where: { id_schoolId: { id: teamId, schoolId } },
    include: {
      cohort: { select: { name: true } },
      _count: { select: { members: true, businesses: true } },
    },
  });
  if (!team) throw notFound("Team not found");
  return team;
}

// ---- Program-Scoped Cohorts & Teams (Batch 3) ----

const programCohortInclude = {
  program: { select: { id: true, name: true, status: true } },
  teams: {
    orderBy: { name: "asc" as const },
    include: {
      members: {
        orderBy: { joinedAt: "asc" as const },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              institutionStudent: { select: { studentCode: true, classGrade: true, section: true } },
            },
          },
        },
      },
      _count: { select: { members: true, businesses: true } },
    },
  },
  _count: { select: { teams: true, members: true } },
} as const;

export async function listProgramCohorts(schoolId: string, programId: string) {
  return prisma.cohort.findMany({
    where: { schoolId, programId },
    orderBy: { createdAt: "desc" },
    include: programCohortInclude,
  });
}

export async function createProgramCohort(
  schoolId: string,
  actorId: string,
  programId: string,
  name: string,
  startDate?: string,
  endDate?: string,
) {
  const existing = await prisma.cohort.findUnique({
    where: { schoolId_name: { schoolId, name } },
    select: { id: true },
  });
  if (existing) throw conflict("A cohort with this name already exists");

  return prisma.$transaction(async (tx) => {
    const cohort = await tx.cohort.create({
      data: {
        schoolId,
        programId,
        name,
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
      },
      include: programCohortInclude,
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "COHORT",
      entityId: cohort.id,
      metadata: { programId, name },
    });
    return cohort;
  });
}

export async function createProgramTeam(
  schoolId: string,
  actorId: string,
  programId: string,
  cohortId: string,
  name: string,
) {
  const cohort = await prisma.cohort.findFirst({
    where: { id: cohortId, schoolId, programId },
    select: { id: true },
  });
  if (!cohort) throw notFound("Cohort not found in this program");

  const existing = await prisma.team.findUnique({
    where: { cohortId_name: { cohortId, name } },
    select: { id: true },
  });
  if (existing) throw conflict("A team with this name already exists in this cohort");

  return prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: { schoolId, cohortId, name },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                institutionStudent: { select: { studentCode: true, classGrade: true, section: true } },
              },
            },
          },
        },
        _count: { select: { members: true, businesses: true } },
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "TEAM",
      entityId: team.id,
      metadata: { programId, cohortId, name },
    });
    return team;
  });
}

export async function addProgramTeamMember(
  schoolId: string,
  actorId: string,
  programId: string,
  cohortId: string,
  teamId: string,
  userId: string,
) {
  const cohort = await prisma.cohort.findFirst({
    where: { id: cohortId, schoolId, programId },
    select: { id: true },
  });
  if (!cohort) throw notFound("Cohort not found in this program");

  const team = await prisma.team.findFirst({
    where: { id: teamId, schoolId, cohortId },
    select: { id: true },
  });
  if (!team) throw notFound("Team not found in this cohort");

  const enrollment = await prisma.programEnrollment.findFirst({
    where: { schoolId, programId, studentId: userId, status: "ACTIVE" },
    select: { id: true },
  });
  if (!enrollment) {
    throw forbidden("Student must be actively enrolled in this program to join a program team");
  }

  const existing = await prisma.teamMember.findUnique({
    where: { cohortId_userId: { cohortId, userId } },
    select: { id: true, teamId: true },
  });
  if (existing) {
    if (existing.teamId === teamId) throw conflict("Student is already in this team");
    throw conflict("Student is already in another team in this cohort");
  }

  return prisma.$transaction(async (tx) => {
    const member = await tx.teamMember.create({
      data: { schoolId, cohortId, teamId, userId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            institutionStudent: { select: { studentCode: true, classGrade: true, section: true } },
          },
        },
      },
    });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "CREATE",
      entityType: "TEAM_MEMBER",
      entityId: member.id,
      metadata: { programId, cohortId, teamId, userId },
    });
    return member;
  });
}

export async function removeProgramTeamMember(
  schoolId: string,
  actorId: string,
  programId: string,
  cohortId: string,
  teamId: string,
  userId: string,
) {
  const cohort = await prisma.cohort.findFirst({
    where: { id: cohortId, schoolId, programId },
    select: { id: true },
  });
  if (!cohort) throw notFound("Cohort not found in this program");

  const member = await prisma.teamMember.findFirst({
    where: { schoolId, cohortId, teamId, userId },
    select: { id: true },
  });
  if (!member) throw notFound("Team member not found");

  return prisma.$transaction(async (tx) => {
    await tx.teamMember.delete({ where: { id: member.id } });
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "DELETE",
      entityType: "TEAM_MEMBER",
      entityId: member.id,
      metadata: { programId, cohortId, teamId, userId },
    });
    return { id: member.id, teamId, userId };
  });
}
