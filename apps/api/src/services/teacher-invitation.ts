import crypto from "crypto";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";

function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function isUniqueViolation(err: unknown): boolean {
  if (err instanceof PrismaClientKnownRequestError && err.code === "P2002") return true;
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === "P2002";
}

function invitationStatus(row: {
  redeemedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}) {
  if (row.revokedAt) return "REVOKED";
  if (row.redeemedAt) return "ACTIVATED";
  if (row.expiresAt.getTime() <= Date.now()) return "EXPIRED";
  return "PENDING";
}

export async function inviteTeacher(
  schoolId: string,
  actorId: string,
  input: { name: string; email: string; expiresInHours: number },
) {
  const email = input.email.trim().toLowerCase();
  const openKey = `${schoolId}:${email}`;
  const token = generateToken();
  const expiresAt = new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000);

  try {
    return await prisma.$transaction(async (tx) => {
      const existingAccounts = await tx.user.findMany({
        where: { schoolId, email: { equals: email, mode: "insensitive" } },
        select: { id: true },
        take: 1,
      });
      if (existingAccounts.length > 0) {
        throw conflict("A user account with this email already exists in the institution");
      }

      await tx.teacherInvitation.updateMany({
        where: {
          openInvitationKey: openKey,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { lte: new Date() },
        },
        data: { openInvitationKey: null },
      });

      const open = await tx.teacherInvitation.findFirst({
        where: {
          openInvitationKey: openKey,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (open) throw conflict("This email already has a pending teacher invitation");

      const invitation = await tx.teacherInvitation.create({
        data: {
          schoolId,
          name: input.name.trim(),
          email,
          tokenHash: hashToken(token),
          expiresAt,
          createdById: actorId,
          openInvitationKey: openKey,
        },
        select: {
          id: true,
          name: true,
          email: true,
          expiresAt: true,
          redeemedAt: true,
          revokedAt: true,
          createdAt: true,
        },
      });
      await writeAuditTx(tx, {
        schoolId,
        actorId,
        action: "CREATE",
        entityType: "TEACHER_INVITATION",
        entityId: invitation.id,
        metadata: { email, expiresAt: expiresAt.toISOString() },
      });
      return {
        invitation: { ...invitation, status: "PENDING" as const },
        token,
        activationPath: `/activate/teacher#token=${encodeURIComponent(token)}`,
      };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const target = String((err as { meta?: { target?: unknown } }).meta?.target ?? "");
      if (target.includes("email") && !target.includes("openInvitationKey")) {
        throw conflict("A user account with this email already exists in the institution");
      }
      if (target.includes("username")) {
        throw conflict("Username already taken in this institution");
      }
      throw conflict("This email already has an invitation or account in the institution");
    }
    throw err;
  }
}

export async function listTeacherProvisioning(schoolId: string) {
  const [teachers, invitations] = await Promise.all([
    prisma.user.findMany({
      where: { schoolId, role: "TEACHER" },
      select: { id: true, name: true, username: true, email: true, status: true, createdAt: true },
      orderBy: { name: "asc" },
    }),
    prisma.teacherInvitation.findMany({
      where: { schoolId },
      select: {
        id: true,
        name: true,
        email: true,
        expiresAt: true,
        redeemedAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);

  return {
    teachers,
    invitations: invitations.map((row) => ({ ...row, status: invitationStatus(row) })),
  };
}

export async function revokeTeacherInvitation(schoolId: string, actorId: string, invitationId: string) {
  const invitation = await prisma.teacherInvitation.findUnique({
    where: { id_schoolId: { id: invitationId, schoolId } },
    select: { id: true },
  });
  if (!invitation) throw notFound("Invitation not found");

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.teacherInvitation.updateMany({
      where: {
        id: invitationId,
        schoolId,
        redeemedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date(), openInvitationKey: null },
    });
    if (claimed.count !== 1) {
      throw conflict("This invitation is no longer revocable");
    }

    const updated = await tx.teacherInvitation.findUnique({
      where: { id_schoolId: { id: invitationId, schoolId } },
      select: {
        id: true,
        name: true,
        email: true,
        expiresAt: true,
        redeemedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
    if (!updated) throw notFound("Invitation not found");
    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "TEACHER_INVITATION",
      entityId: invitationId,
      metadata: { event: "REVOKED" },
    });
    return { ...updated, status: "REVOKED" as const };
  });
}

export async function previewTeacherInvitation(token: string) {
  const invitation = await prisma.teacherInvitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      schoolId: true,
      name: true,
      email: true,
      revokedAt: true,
      redeemedAt: true,
      expiresAt: true,
      school: { select: { name: true } },
    },
  });
  if (!invitation) return { status: "INVALID" as const };
  if (invitation.revokedAt) {
    return { status: "REVOKED" as const, schoolName: invitation.school.name };
  }
  if (invitation.redeemedAt) {
    return { status: "ACTIVATED" as const, schoolName: invitation.school.name };
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    return { status: "EXPIRED" as const, schoolName: invitation.school.name, expiresAt: invitation.expiresAt };
  }
  return {
    status: "VALID" as const,
    schoolName: invitation.school.name,
    teacherName: invitation.name,
    email: invitation.email,
    expiresAt: invitation.expiresAt,
  };
}

export async function activateTeacher(input: {
  invitationToken: string;
  username: string;
  password: string;
}) {
  const tokenHash = hashToken(input.invitationToken);

  try {
    return await prisma.$transaction(async (tx) => {
      const invitation = await tx.teacherInvitation.findUnique({
        where: { tokenHash },
      });
      if (!invitation) throw badRequest("Invalid invitation token");
      if (invitation.revokedAt) throw forbidden("This invitation has been revoked");
      if (invitation.redeemedAt) throw conflict("This invitation has already been activated");
      if (invitation.expiresAt.getTime() <= Date.now()) throw forbidden("This invitation has expired");

      const existingEmails = await tx.user.findMany({
        where: { schoolId: invitation.schoolId, email: { equals: invitation.email, mode: "insensitive" } },
        select: { id: true },
        take: 1,
      });
      if (existingEmails.length > 0) throw conflict("A user account with this email already exists");

      const normalizedUsername = input.username.trim().toLowerCase();
      const existingUsernames = await tx.user.findMany({
        where: { schoolId: invitation.schoolId, username: { equals: normalizedUsername, mode: "insensitive" } },
        select: { id: true },
        take: 1,
      });
      if (existingUsernames.length > 0) throw conflict("Username already taken in this institution");

      const claimed = await tx.teacherInvitation.updateMany({
        where: {
          id: invitation.id,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { redeemedAt: new Date(), openInvitationKey: null },
      });
      if (claimed.count !== 1) throw conflict("This invitation is no longer available");

      const user = await tx.user.create({
        data: {
          schoolId: invitation.schoolId,
          name: invitation.name,
          username: normalizedUsername,
          email: invitation.email,
          passwordHash: hashPassword(input.password),
          role: "TEACHER",
          status: "ACTIVE",
        },
        select: { id: true, name: true, username: true, email: true, role: true, schoolId: true, status: true },
      });

      await tx.teacherInvitation.update({
        where: { id: invitation.id },
        data: { activatedUserId: user.id },
      });

      await writeAuditTx(tx, {
        schoolId: invitation.schoolId,
        actorId: user.id,
        action: "CREATE",
        entityType: "TEACHER_ACTIVATION",
        entityId: user.id,
        metadata: { invitationId: invitation.id },
      });

      return { user, schoolId: invitation.schoolId };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      const target = String((err as { meta?: { target?: unknown } }).meta?.target ?? "");
      if (target.includes("username")) {
        throw conflict("Username already taken in this institution");
      }
      if (target.includes("email")) {
        throw conflict("A user account with this email already exists in the institution");
      }
      throw conflict("This account or invitation has already been used");
    }
    throw err;
  }
}
