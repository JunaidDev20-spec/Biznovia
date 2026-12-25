import crypto from "crypto";
import prisma from "../lib/prisma.js";
import { notFound, forbidden } from "../lib/errors.js";
import { activateRosterStudent } from "./student-authorization.js";

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * List invitations for a cohort (teacher view).
 * Never returns token hashes.
 */
export async function getInvitations(schoolId: string, cohortId: string) {
  // Verify cohort belongs to school
  const cohort = await prisma.cohort.findUnique({
    where: { id_schoolId: { id: cohortId, schoolId } },
  });
  if (!cohort) throw notFound("Cohort not found");

  return prisma.studentInvitation.findMany({
    where: { schoolId, cohortId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      expiresAt: true,
      redeemedAt: true,
      createdAt: true,
      teamId: true,
    },
  });
}

/**
 * Register a student from an invitation token.
 * School and cohort come from the invitation, never from the client.
 * If the invitation has a teamId, the student is assigned to that team.
 *
 * Registration and invitation redemption happen atomically.
 */
export async function registerStudent(input: {
  invitationToken: string;
  username: string;
  email: string;
  password: string;
}) {
  const tokenHash = hashToken(input.invitationToken);
  const rosterInvitation = await prisma.programInvitation.findUnique({
    where: { tokenHash },
    select: { institutionStudentId: true },
  });
  if (!rosterInvitation?.institutionStudentId) {
    throw forbidden("Student registration requires an invitation linked to an institution roster record");
  }

  return activateRosterStudent({
    invitationToken: input.invitationToken,
    username: input.username,
    email: input.email,
    password: input.password,
  });
}
