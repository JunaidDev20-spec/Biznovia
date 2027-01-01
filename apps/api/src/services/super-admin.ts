import prisma from "../lib/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { hashPassword } from "../lib/password.js";
import { writeAuditTx } from "./audit.js";

export async function getGlobalDashboard() {
  const [institutions, activeInstitutions, suspendedInstitutions, users, admins, activeUsers] =
    await Promise.all([
      prisma.school.count(),
      prisma.school.count({ where: { status: "ACTIVE" } }),
      prisma.school.count({ where: { status: "SUSPENDED" } }),
      prisma.user.count(),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.count({ where: { status: "ACTIVE" } }),
    ]);
  return {
    institutions,
    activeInstitutions,
    suspendedInstitutions,
    users,
    institutionAdmins: admins,
    activeUsers,
  };
}

export async function listInstitutions(query?: string) {
  const q = query?.trim();
  return prisma.school.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: {
          users: true,
          enterprisePrograms: true,
          institutionStudents: true,
        },
      },
    },
  });
}

export async function createInstitution(actorId: string, input: { name: string; slug: string }) {
  const name = input.name.trim();
  const slug = input.slug.trim().toLowerCase();
  try {
    return await prisma.$transaction(async (tx) => {
      const school = await tx.school.create({
        data: { name, slug, status: "ACTIVE" },
        include: { _count: { select: { users: true, enterprisePrograms: true, institutionStudents: true } } },
      });
      await writeAuditTx(tx, {
        schoolId: school.id,
        actorId: null,
        action: "CREATE",
        entityType: "INSTITUTION",
        entityId: school.id,
        metadata: { name, slug, status: "ACTIVE", superAdminId: actorId },
      });
      return school;
    });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2002") {
      throw conflict("An institution with this slug already exists");
    }
    throw err;
  }
}

export async function getInstitution(id: string) {
  const institution = await prisma.school.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          users: true,
          enterprisePrograms: true,
          institutionStudents: true,
          cohorts: true,
          teams: true,
        },
      },
    },
  });
  if (!institution) throw notFound("Institution not found");
  return institution;
}

export async function updateInstitutionStatus(actorId: string, id: string, status: "ACTIVE" | "SUSPENDED") {
  const institution = await prisma.school.findUnique({ where: { id }, select: { id: true, name: true, status: true } });
  if (!institution) throw notFound("Institution not found");
  if (institution.status === status) throw conflict(`Institution is already ${status.toLowerCase()}`);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.school.update({
      where: { id },
      data: { status },
    });
    await writeAuditTx(tx, {
      schoolId: id,
      actorId: null,
      action: status === "SUSPENDED" ? "SUSPEND" : "REACTIVATE",
      entityType: "INSTITUTION",
      entityId: id,
      metadata: { institutionName: institution.name, status, superAdminId: actorId },
    });
    return updated;
  });
}

export async function listInstitutionAdmins(institutionId: string) {
  const institution = await prisma.school.findUnique({ where: { id: institutionId }, select: { id: true } });
  if (!institution) throw notFound("Institution not found");
  return prisma.user.findMany({
    where: { schoolId: institutionId, role: "ADMIN" },
    select: { id: true, name: true, username: true, email: true, status: true, createdAt: true },
    orderBy: { name: "asc" },
  });
}

export async function createInstitutionAdmin(
  actorId: string,
  institutionId: string,
  input: { name: string; username: string; email: string; password: string },
) {
  const institution = await prisma.school.findUnique({ where: { id: institutionId }, select: { id: true, name: true } });
  if (!institution) throw notFound("Institution not found");
  if (institutionId === "") throw badRequest("Institution is required");

  const username = input.username.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();
  try {
    return await prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          schoolId: institutionId,
          name: input.name.trim(),
          username,
          email,
          passwordHash: hashPassword(input.password),
          role: "ADMIN",
          status: "ACTIVE",
        },
        select: { id: true, name: true, username: true, email: true, role: true, status: true, schoolId: true, createdAt: true },
      });
      await writeAuditTx(tx, {
        schoolId: institutionId,
        actorId: null,
        action: "CREATE",
        entityType: "INSTITUTION_ADMIN",
        entityId: admin.id,
        metadata: { institutionName: institution.name, username, email, superAdminId: actorId },
      });
      return admin;
    });
  } catch (err) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2002") {
      throw conflict("Username or email already exists in this institution");
    }
    throw err;
  }
}

export async function updateInstitutionAdminStatus(
  actorId: string,
  institutionId: string,
  adminId: string,
  status: "ACTIVE" | "SUSPENDED",
) {
  const admin = await prisma.user.findUnique({
    where: { id_schoolId: { id: adminId, schoolId: institutionId } },
    select: { id: true, role: true, status: true, name: true },
  });
  if (!admin) throw notFound("Institution Admin not found");
  if (admin.role !== "ADMIN") throw forbidden("This account is not an Institution Admin");
  if (admin.status === status) throw conflict(`Institution Admin is already ${status.toLowerCase()}`);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id_schoolId: { id: adminId, schoolId: institutionId } },
      data: { status },
      select: { id: true, name: true, username: true, email: true, role: true, status: true, schoolId: true },
    });
    await writeAuditTx(tx, {
      schoolId: institutionId,
      actorId: null,
      action: status === "SUSPENDED" ? "SUSPEND" : "REACTIVATE",
      entityType: "INSTITUTION_ADMIN",
      entityId: adminId,
      metadata: { adminName: admin.name, status, superAdminId: actorId },
    });
    return updated;
  });
}
