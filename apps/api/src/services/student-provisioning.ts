import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../lib/prisma.js";
import { env, validateProductionFrontendOrigin } from "../lib/env.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { hashPassword } from "../lib/password.js";
import { writeAuditTx } from "./audit.js";
import {
  decryptCredentialPassword,
  encryptCredentialPassword,
  sanitizeSmtpError,
  sendStudentCredentialEmail,
} from "../lib/email.js";

export interface ProvisioningResult {
  accountCreated: boolean;
  emailStatus: "SENT" | "FAILED" | "PENDING";
  deliveryState: "ACCEPTED" | "FAILED" | "PENDING";
  studentId: string;
  account: { id: string; username: string; email: string; name: string } | null;
  message: string;
  failureReason?: string;
}

function generateTemporaryPassword(): string {
  let password = "";
  do {
    password = crypto.randomBytes(18).toString("base64url");
  } while (password.length < 24);
  return password;
}

function loginUrl(): string {
  const nodeEnv = process.env.NODE_ENV ?? env.NODE_ENV;
  const rawOrigin =
    process.env.FRONTEND_ORIGIN !== undefined
      ? process.env.FRONTEND_ORIGIN.trim()
      : env.FRONTEND_ORIGIN;

  if (nodeEnv === "production") {
    const validated = validateProductionFrontendOrigin(rawOrigin);
    return `${validated}/login`;
  }

  if (rawOrigin) {
    let parsed: URL;
    try {
      parsed = new URL(rawOrigin);
    } catch {
      throw new Error("FRONTEND_ORIGIN must be a valid URL.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("FRONTEND_ORIGIN must use HTTP or HTTPS.");
    }
    return `${rawOrigin.replace(/\/$/, "")}/login`;
  }

  return "http://localhost:5173/login";
}

export async function provisionInstitutionStudent(
  schoolId: string,
  actorId: string,
  institutionStudentId: string,
  context?: { programId?: string; cohortId?: string; teamId?: string },
): Promise<ProvisioningResult> {
  const roster = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id: institutionStudentId, schoolId } },
  });
  if (!roster) throw notFound("Student record not found");
  if (roster.status !== "ACTIVE") throw conflict("This student record is not active");
  if (roster.userId) throw conflict("This student already has an account");
  const registeredEmail = roster.email?.trim().toLowerCase();
  if (!registeredEmail) throw badRequest("A personal email address is required before account provisioning");
  if (registeredEmail.length > 254 || !z.string().email().safeParse(registeredEmail).success) {
    throw badRequest("The student's registered personal email address is invalid");
  }

  const username = roster.studentCode.trim().toLowerCase();
  const tempPassword = generateTemporaryPassword();
  const prohibited = [roster.fullName, roster.studentCode, roster.email].filter(Boolean);
  if (prohibited.some((value) => tempPassword.toLowerCase().includes(value!.toLowerCase()))) {
    throw new Error("Temporary password generation failed");
  }

  const encrypted = encryptCredentialPassword(tempPassword);
  let deliveryStatus: "SENT" | "FAILED" | "PENDING" = "PENDING";

  let provisioned: { id: string; username: string; email: string; name: string };
  try {
    provisioned = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { schoolId, username: { equals: username, mode: "insensitive" } },
        select: { id: true },
      });
      if (existing) throw conflict("A student account with this Student ID already exists");

      const account = await tx.user.create({
        data: {
          schoolId,
          name: roster.fullName,
          username,
          email: registeredEmail,
          passwordHash: hashPassword(tempPassword),
          mustChangePassword: true,
          role: "STUDENT",
        },
        select: { id: true, username: true, email: true, name: true },
      });

      await tx.institutionStudent.update({
        where: { id_schoolId: { id: roster.id, schoolId } },
        data: { userId: account.id },
      });

      const revokedInvitations = await tx.programInvitation.updateMany({
        where: {
          schoolId,
          institutionStudentId: roster.id,
          redeemedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { revokedAt: new Date(), openAuthorizationKey: null },
      });

      await tx.studentCredentialDelivery.upsert({
        where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
        create: {
          schoolId,
          institutionStudentId: roster.id,
          userId: account.id,
          recipientEmail: registeredEmail,
          ...encrypted,
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        },
        update: {
          userId: account.id,
          recipientEmail: registeredEmail,
          ...encrypted,
          status: "PENDING",
          expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
          sentAt: null,
          failedAt: null,
          failureReason: null,
        },
      });

      if (context?.programId) {
        await tx.programEnrollment.upsert({
          where: {
            schoolId_programId_studentId: {
              schoolId,
              programId: context.programId,
              studentId: account.id,
            },
          },
          create: {
            schoolId,
            programId: context.programId,
            studentId: account.id,
            enrolledById: actorId,
            status: "ACTIVE",
          },
          update: { status: "ACTIVE", withdrawnById: null },
        });
      }

      if (context?.teamId && context?.cohortId) {
        await tx.teamMember.create({
          data: {
            schoolId,
            cohortId: context.cohortId,
            teamId: context.teamId,
            userId: account.id,
          },
        }).catch((err) => {
          if (!String((err as { code?: string }).code).includes("P2002")) throw err;
        });
      }

      await writeAuditTx(tx, {
        schoolId,
        actorId,
        action: "CREATE",
        entityType: "STUDENT_ACTIVATION",
        entityId: account.id,
        metadata: {
          institutionStudentId: roster.id,
          studentCode: roster.studentCode,
          event: "PROVISIONED",
          revokedOpenInvitationCount: revokedInvitations.count,
        },
      });

      return account;
    });
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "P2002"
    ) {
      throw conflict("This student already has an account");
    }
    throw err;
  }

  let failureReason: string | undefined;
  try {
    const emailResult = await sendStudentCredentialEmail({
      studentName: provisioned.name,
      studentId: roster.studentCode,
      temporaryPassword: tempPassword,
      recipientEmail: registeredEmail,
      loginUrl: loginUrl(),
    });
    console.info("[credential-email] provisioning delivery accepted", {
      studentId: roster.studentCode,
      recipientEmail: registeredEmail,
      messageId: emailResult.messageId,
      accepted: emailResult.accepted,
    });
    deliveryStatus = "SENT";
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      data: { status: "SENT", sentAt: new Date(), failedAt: null, failureReason: null },
    });
  } catch (err) {
    deliveryStatus = "FAILED";
    failureReason = sanitizeSmtpError(err);
    console.warn("[credential-email] provisioning delivery failed", {
      studentId: roster.studentCode,
      recipientEmail: registeredEmail,
      failureReason,
    });
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      data: { status: "FAILED", failedAt: new Date(), failureReason },
    });
  }

  return {
    accountCreated: true,
    emailStatus: deliveryStatus,
    deliveryState: deliveryStatus === "SENT" ? "ACCEPTED" : deliveryStatus,
    studentId: roster.studentCode,
    account: provisioned,
    ...(failureReason ? { failureReason } : {}),
    message: deliveryStatus === "SENT"
      ? "Student account created and credential email accepted by SMTP server for delivery"
      : `Student account created but credential email delivery failed: ${failureReason}`,
  };
}

export async function resendStudentCredentialEmail(
  schoolId: string,
  institutionStudentId: string,
) {
  const delivery = await prisma.studentCredentialDelivery.findUnique({
    where: { institutionStudentId_schoolId: { institutionStudentId, schoolId } },
  });
  if (!delivery) throw notFound("No credential delivery record exists");
  if (delivery.expiresAt.getTime() <= Date.now()) {
    throw conflict("The temporary credential delivery window has expired");
  }

  const roster = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id: institutionStudentId, schoolId } },
  });
  if (!roster) throw notFound("Student record not found");

  const temporaryPassword = decryptCredentialPassword(
    delivery.encryptedPassword,
    delivery.encryptionIv,
    delivery.encryptionTag,
  );

  try {
    const emailResult = await sendStudentCredentialEmail({
      studentName: roster.fullName,
      studentId: roster.studentCode,
      temporaryPassword,
      recipientEmail: delivery.recipientEmail,
      loginUrl: loginUrl(),
    });
    console.info("[credential-email] resend delivery accepted", {
      studentId: roster.studentCode,
      recipientEmail: delivery.recipientEmail,
      messageId: emailResult.messageId,
      accepted: emailResult.accepted,
    });
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId, schoolId } },
      data: { status: "SENT", sentAt: new Date(), failedAt: null, failureReason: null },
    });
    return {
      status: "SENT" as const,
      deliveryState: "ACCEPTED" as const,
      messageId: emailResult.messageId,
      accepted: emailResult.accepted,
      message: "Credential email accepted by SMTP server for delivery",
    };
  } catch (err) {
    const failureReason = sanitizeSmtpError(err);
    console.warn("[credential-email] resend delivery failed", {
      studentId: roster.studentCode,
      recipientEmail: delivery.recipientEmail,
      failureReason,
    });
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId, schoolId } },
      data: { status: "FAILED", failedAt: new Date(), failureReason },
    });
    return {
      status: "FAILED" as const,
      deliveryState: "FAILED" as const,
      failureReason,
      message: `Credential email delivery failed: ${failureReason}`,
    };
  }
}

export async function reissueStudentCredential(
  schoolId: string,
  actorId: string,
  institutionStudentId: string,
) {
  const roster = await prisma.institutionStudent.findUnique({
    where: { id_schoolId: { id: institutionStudentId, schoolId } },
    select: {
      id: true,
      studentCode: true,
      fullName: true,
      email: true,
      status: true,
      userId: true,
    },
  });
  if (!roster) throw notFound("Student record not found");
  if (roster.status !== "ACTIVE") throw conflict("This student record is not active");
  if (!roster.userId) throw conflict("This student does not have an account yet");

  const registeredEmail = roster.email?.trim().toLowerCase();
  if (!registeredEmail) throw badRequest("A personal email address is required before issuing credentials");
  if (registeredEmail.length > 254 || !z.string().email().safeParse(registeredEmail).success) {
    throw badRequest("The student's registered personal email address is invalid");
  }

  const tempPassword = generateTemporaryPassword();
  const encrypted = encryptCredentialPassword(tempPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id_schoolId: { id: roster.userId!, schoolId } },
      data: {
        passwordHash: hashPassword(tempPassword),
        mustChangePassword: true,
      },
    });

    await tx.studentCredentialDelivery.upsert({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      create: {
        schoolId,
        institutionStudentId: roster.id,
        userId: roster.userId!,
        recipientEmail: registeredEmail,
        ...encrypted,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
      },
      update: {
        recipientEmail: registeredEmail,
        ...encrypted,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        sentAt: null,
        failedAt: null,
        failureReason: null,
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId,
      action: "UPDATE",
      entityType: "STUDENT_ACTIVATION",
      entityId: roster.userId!,
      metadata: {
        institutionStudentId: roster.id,
        studentCode: roster.studentCode,
        event: "CREDENTIAL_REISSUED",
      },
    });
  });

  try {
    const emailResult = await sendStudentCredentialEmail({
      studentName: roster.fullName,
      studentId: roster.studentCode,
      temporaryPassword: tempPassword,
      recipientEmail: registeredEmail,
      loginUrl: loginUrl(),
    });
    console.info("[credential-email] reissue delivery accepted", {
      studentId: roster.studentCode,
      recipientEmail: registeredEmail,
      messageId: emailResult.messageId,
      accepted: emailResult.accepted,
    });
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      data: { status: "SENT", sentAt: new Date(), failedAt: null, failureReason: null },
    });
    return {
      status: "SENT" as const,
      deliveryState: "ACCEPTED" as const,
      messageId: emailResult.messageId,
      accepted: emailResult.accepted,
      message: "Replacement temporary credential issued and accepted by SMTP server for delivery",
    };
  } catch (err) {
    const failureReason = sanitizeSmtpError(err);
    console.warn("[credential-email] reissue delivery failed", {
      studentId: roster.studentCode,
      recipientEmail: registeredEmail,
      failureReason,
    });
    await prisma.studentCredentialDelivery.update({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      data: { status: "FAILED", failedAt: new Date(), failureReason },
    });
    return {
      status: "FAILED" as const,
      deliveryState: "FAILED" as const,
      failureReason,
      message: `Replacement credential email delivery failed: ${failureReason}`,
    };
  }
}
