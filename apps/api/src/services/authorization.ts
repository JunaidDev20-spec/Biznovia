import type { Prisma, PrismaClient } from "@prisma/client";
import { forbidden, notFound } from "../lib/errors.js";

/**
 * Accepts either the global PrismaClient or an active transaction client so
 * authorization checks always participate in the caller's transaction boundary.
 */
export type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Program IDs explicitly assigned to a teacher inside one school.
 * An empty array always means NO program or business access (strict default-deny).
 */
export async function getTeacherAssignedProgramIds(
  db: DbClient,
  schoolId: string,
  teacherId: string,
): Promise<string[]> {
  const assignments = await db.teacherProgramAssignment.findMany({
    where: { schoolId, teacherId },
    select: { programId: true },
  });
  return assignments.map((assignment) => assignment.programId);
}

/**
 * Builds a strict tenant- and program-scoped Prisma filter for Business reads.
 * When `programIds` is empty, matches zero rows rather than widening to school-wide.
 */
export function teacherBusinessWhere(
  schoolId: string,
  programIds: string[],
): Prisma.BusinessWhereInput {
  if (programIds.length === 0) {
    return { schoolId, id: { in: [] } };
  }

  return {
    schoolId,
    OR: [
      { enterpriseProgramId: { in: programIds } },
      {
        team: {
          members: {
            some: {
              user: {
                programEnrollments: {
                  some: {
                    schoolId,
                    programId: { in: programIds },
                    status: "ACTIVE",
                  },
                },
              },
            },
          },
        },
      },
    ],
  };
}

/**
 * Verify a caller has access to an EnterpriseProgram within their school.
 *
 * - Always checks program existence within `schoolId` first (404 before 403).
 * - ADMIN has school-wide access without requiring TeacherProgramAssignment rows.
 * - TEACHER must hold an explicit assignment to `programId` inside `schoolId`.
 * - Any other role fails closed with 403 (callers handle STUDENT rules separately).
 */
export async function assertTeacherProgramAccess(
  db: DbClient,
  schoolId: string,
  role: string,
  userId: string,
  programId: string,
): Promise<void> {
  const program = await db.enterpriseProgram.findUnique({
    where: { id_schoolId: { id: programId, schoolId } },
    select: { id: true },
  });
  if (!program) throw notFound("Program not found");

  if (role === "ADMIN") return;
  if (role !== "TEACHER") {
    throw forbidden("You do not have access to this program");
  }

  const assignment = await db.teacherProgramAssignment.findFirst({
    where: {
      schoolId,
      programId,
      teacherId: userId,
    },
    select: { id: true },
  });
  if (!assignment) {
    throw forbidden("You are not assigned to this program");
  }
}

/**
 * Verify a caller may access a Business within their school.
 *
 * - Always checks business existence within `schoolId` first (404 before 403).
 * - ADMIN has school-wide access without requiring TeacherProgramAssignment rows.
 * - TEACHER must be assigned to the business's program (directly via
 *   `enterpriseProgramId`, or via a team member actively enrolled in an
 *   assigned program). Unassigned teachers are ALWAYS denied.
 * - Any other role fails closed with 403 (callers handle STUDENT rules separately).
 */
export async function assertTeacherBusinessAccess(
  db: DbClient,
  schoolId: string,
  role: string,
  userId: string,
  businessId: string,
): Promise<void> {
  const business = await db.business.findUnique({
    where: { id_schoolId: { id: businessId, schoolId } },
    select: { id: true },
  });
  if (!business) throw notFound("Business not found");

  if (role === "ADMIN") return;
  if (role !== "TEACHER") {
    throw forbidden("You do not have access to this business");
  }

  const programIds = await getTeacherAssignedProgramIds(db, schoolId, userId);
  if (programIds.length === 0) {
    throw forbidden("You do not have access to this business");
  }

  const scoped = await db.business.findFirst({
    where: {
      AND: [
        { id: businessId, schoolId },
        teacherBusinessWhere(schoolId, programIds),
      ],
    },
    select: { id: true },
  });
  if (!scoped) {
    throw forbidden("You do not have access to this business");
  }
}
