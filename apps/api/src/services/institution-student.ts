import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import type { InstitutionStudentStatus, Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import { parseRosterCsv, studentCodeKey, type RosterCsvIssue } from "@biznovia/shared";

const studentSelect = {
  id: true,
  studentCode: true,
  fullName: true,
  classGrade: true,
  section: true,
  email: true,
  status: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: { id: true, username: true, email: true, name: true, status: true },
  },
  credentialDelivery: { select: { status: true, failureReason: true } },
} satisfies Prisma.InstitutionStudentSelect;

type StudentRow = Prisma.InstitutionStudentGetPayload<{ select: typeof studentSelect }>;

export interface InstitutionStudentView {
  id: string;
  studentCode: string;
  fullName: string;
  classGrade: string;
  section: string | null;
  email: string | null;
  status: InstitutionStudentStatus;
  accountActivated: boolean;
  account: {
    id: string;
    username: string;
    email: string;
    name: string;
    status: string;
  } | null;
  credentialEmailStatus: "PENDING" | "SENT" | "FAILED" | null;
  credentialEmailFailureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toView(row: StudentRow): InstitutionStudentView {
  return {
    id: row.id,
    studentCode: row.studentCode,
    fullName: row.fullName,
    classGrade: row.classGrade,
    section: row.section,
    email: row.email,
    status: row.status,
    accountActivated: row.userId !== null,
    account: row.user,
    credentialEmailStatus: row.credentialDelivery?.status ?? null,
    credentialEmailFailureReason: row.credentialDelivery?.failureReason ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isUniqueViolation(err: unknown): boolean {
  if (err instanceof PrismaClientKnownRequestError && err.code === "P2002") return true;
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2002";
}

export async function listInstitutionStudents(
  schoolId: string,
  filters: {
    q?: string;
    status?: InstitutionStudentStatus;
    activation?: "activated" | "pending";
    classGrade?: string;
    section?: string;
    page?: number;
    pageSize?: number;
  },
) {
  const where: Prisma.InstitutionStudentWhereInput = { schoolId };
  if (filters.status) where.status = filters.status;
  if (filters.activation === "activated") where.userId = { not: null };
  if (filters.activation === "pending") where.userId = null;
  if (filters.classGrade) where.classGrade = { equals: filters.classGrade, mode: "insensitive" };
  if (filters.section) where.section = { equals: filters.section, mode: "insensitive" };
  if (filters.q) {
    where.OR = [
      { fullName: { contains: filters.q, mode: "insensitive" } },
      { studentCode: { contains: filters.q, mode: "insensitive" } },
      { email: { contains: filters.q, mode: "insensitive" } },
      { classGrade: { contains: filters.q, mode: "insensitive" } },
    ];
  }

  const [rows, total] = await prisma.$transaction([
    prisma.institutionStudent.findMany({
      where,
      select: studentSelect,
      orderBy: [{ classGrade: "asc" }, { fullName: "asc" }, { id: "asc" }],
      skip: ((filters.page ?? 1) - 1) * (filters.pageSize ?? 100),
      take: filters.pageSize ?? 100,
    }),
    prisma.institutionStudent.count({ where }),
  ]);

  return { students: rows.map(toView), total };
}

export async function getInstitutionStudent(schoolId: string, id: string) {
  const row = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id, schoolId } },
    select: studentSelect,
  });
  if (!row) throw notFound("Student record not found");
  return toView(row);
}

export async function createInstitutionStudent(
  schoolId: string,
  actorId: string,
  input: {
    studentCode: string;
    fullName: string;
    classGrade: string;
    section?: string;
    email: string;
  },
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.institutionStudent.create({
        data: {
          schoolId,
          studentCode: input.studentCode.trim(),
          studentCodeKey: studentCodeKey(input.studentCode),
          fullName: input.fullName.trim(),
          classGrade: input.classGrade.trim(),
          section: input.section?.trim() || null,
          email: input.email.trim().toLowerCase(),
        },
        select: studentSelect,
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId,
        action: "CREATE",
        entityType: "INSTITUTION_STUDENT",
        entityId: row.id,
        metadata: { studentCode: row.studentCode, fullName: row.fullName },
      });
      return toView(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict("A student with this ID already exists in this institution");
    }
    throw err;
  }
}

export async function updateInstitutionStudent(
  schoolId: string,
  actorId: string,
  id: string,
  input: {
    studentCode?: string;
    fullName?: string;
    classGrade?: string;
    section?: string | null;
    email?: string | null;
    status?: InstitutionStudentStatus;
  },
) {
  const existing = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id, schoolId } },
    select: { id: true },
  });
  if (!existing) throw notFound("Student record not found");

  const data: Prisma.InstitutionStudentUpdateInput = {};
  if (input.studentCode !== undefined) {
    data.studentCode = input.studentCode.trim();
    data.studentCodeKey = studentCodeKey(input.studentCode);
  }
  if (input.fullName !== undefined) data.fullName = input.fullName.trim();
  if (input.classGrade !== undefined) data.classGrade = input.classGrade.trim();
  if (input.section !== undefined) data.section = input.section?.trim() || null;
  if (input.email !== undefined) {
    if (input.email === null) data.email = null;
    else {
      const trimmed = input.email.trim().toLowerCase();
      data.email = trimmed.length === 0 ? null : trimmed;
    }
  }
  if (input.status !== undefined) data.status = input.status;
  if (Object.keys(data).length === 0) throw badRequest("No changes were provided");

  try {
    return await prisma.$transaction(async (tx) => {
      const row = await tx.institutionStudent.update({
        where: { id_schoolId: { id, schoolId } },
        data,
        select: studentSelect,
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId,
        action: "UPDATE",
        entityType: "INSTITUTION_STUDENT",
        entityId: id,
        metadata: { studentCode: row.studentCode, status: row.status },
      });
      return toView(row);
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict("A student with this ID already exists in this institution");
    }
    throw err;
  }
}

export interface RosterImportSummary {
  createdCount: number;
  rejectedCount: number;
  duplicateCount: number;
  created: Array<{ rowNumber: number; id: string; studentCode: string; fullName: string }>;
  rejected: RosterCsvIssue[];
  duplicates: RosterCsvIssue[];
}

export async function importInstitutionStudents(
  schoolId: string,
  actorId: string,
  csv: string,
): Promise<RosterImportSummary> {
  const parsed = parseRosterCsv(csv);
  const rejected = [...parsed.rejected];
  const duplicates = [...parsed.duplicates];
  const created: RosterImportSummary["created"] = [];

  if (parsed.rows.length > 0) {
    const keys = parsed.rows.map((row) => studentCodeKey(row.studentCode));
    const existing = await prisma.institutionStudent.findMany({
      where: { schoolId, studentCodeKey: { in: keys } },
      select: { studentCodeKey: true },
    });
    const existingKeys = new Set(existing.map((row) => row.studentCodeKey));

    for (const row of parsed.rows) {
      if (existingKeys.has(studentCodeKey(row.studentCode))) {
        duplicates.push({
          rowNumber: row.rowNumber,
          studentCode: row.studentCode,
          message: "Student ID already exists in this institution",
        });
        continue;
      }
      try {
        const saved = await prisma.$transaction(async (tx) => {
          const record = await tx.institutionStudent.create({
            data: {
              schoolId,
              studentCode: row.studentCode,
              studentCodeKey: studentCodeKey(row.studentCode),
              fullName: row.fullName,
              classGrade: row.classGrade,
              section: row.section,
              email: row.email,
            },
            select: { id: true, studentCode: true, fullName: true },
          });
          await writeAuditTx(tx, {
            schoolId,
            actorId,
            action: "CREATE",
            entityType: "INSTITUTION_STUDENT",
            entityId: record.id,
            metadata: { studentCode: record.studentCode, source: "CSV" },
          });
          return record;
        });
        created.push({ rowNumber: row.rowNumber, ...saved });
        existingKeys.add(studentCodeKey(row.studentCode));
      } catch (err) {
        if (isUniqueViolation(err)) {
          duplicates.push({
            rowNumber: row.rowNumber,
            studentCode: row.studentCode,
            message: "Student ID already exists in this institution",
          });
          continue;
        }
        throw err;
      }
    }
  }

  return {
    createdCount: created.length,
    rejectedCount: rejected.length,
    duplicateCount: duplicates.length,
    created,
    rejected,
    duplicates,
  };
}

export function rosterCsvTemplate(): string {
  return "studentId,fullName,classGrade,section,email\nSTU-001,Asha Rao,8,A,student@example.com\n";
}
