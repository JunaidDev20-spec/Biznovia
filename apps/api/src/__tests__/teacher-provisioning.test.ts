import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import {
  cleanupSecondSchool,
  createAssignedProgram,
  createSchoolAdmin,
  createSecondSchool,
  emailFor,
} from "./helpers.js";
import { signToken } from "../lib/jwt.js";
import { hashPassword } from "../lib/password.js";

describe("institution-admin teacher provisioning", () => {
  let schoolA: Awaited<ReturnType<typeof createSecondSchool>>;
  let schoolB: Awaited<ReturnType<typeof createSecondSchool>>;
  let adminA: Awaited<ReturnType<typeof createSchoolAdmin>>;
  let adminB: Awaited<ReturnType<typeof createSchoolAdmin>>;
  let adminAToken = "";
  let adminBToken = "";
  let teacherToken = "";
  let programId = "";
  let invitedEmail = "";
  let invitationToken = "";
  let invitationId = "";

  beforeAll(async () => {
    schoolA = await createSecondSchool();
    schoolB = await createSecondSchool();
    adminA = await createSchoolAdmin(schoolA.school.id, "teacher-provision-a");
    adminB = await createSchoolAdmin(schoolB.school.id, "teacher-provision-b");
    adminAToken = signToken({
      userId: adminA.id,
      schoolId: schoolA.school.id,
      role: "ADMIN",
      username: adminA.username,
    });
    adminBToken = signToken({
      userId: adminB.id,
      schoolId: schoolB.school.id,
      role: "ADMIN",
      username: adminB.username,
    });
    teacherToken = signToken({
      userId: schoolA.teacher.id,
      schoolId: schoolA.school.id,
      role: "TEACHER",
      username: schoolA.teacher.username,
    });
  });

  afterAll(async () => {
    await prisma.teacherInvitation.deleteMany({ where: { schoolId: { in: [schoolA?.school.id, schoolB?.school.id] } } }).catch(() => undefined);
    await cleanupSecondSchool(schoolA.school.id).catch(() => undefined);
    await cleanupSecondSchool(schoolB.school.id).catch(() => undefined);
  });

  it("allows an admin to invite and duplicate protection fails closed", async () => {
    invitedEmail = `invited-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Invited Teacher", email: invitedEmail, expiresInHours: 24 });
    expect(invited.status).toBe(201);
    invitationToken = invited.body.data.token;
    invitationId = invited.body.data.invitation.id;
    expect(invitationToken).toBeTruthy();
    expect(invited.body.data.invitation).not.toHaveProperty("tokenHash");

    const duplicate = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Invited Teacher", email: invitedEmail, expiresInHours: 24 });
    expect(duplicate.status).toBe(409);
  });

  it("revokes pending invitations and denies cross-institution revocation", async () => {
    const invitedEmail = `revoke-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Revoke Teacher", email: invitedEmail, expiresInHours: 24 });
    expect(invited.status).toBe(201);
    const invitationId = invited.body.data.invitation.id;

    const cross = await request(app)
      .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
      .set("Authorization", `Bearer ${adminBToken}`)
      .send({});
    expect(cross.status).toBe(404);

    const revoked = await request(app)
      .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({});
    expect(revoked.status).toBe(200);

    const replay = await request(app)
      .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({});
    expect(replay.status).toBe(409);
  });

  it("expires and replaces an invitation without a permanent open-key block", async () => {
    const email = `replace-${Date.now()}@example.com`;
    const first = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Replacement Teacher", email, expiresInHours: 24 });
    expect(first.status).toBe(201);
    await prisma.teacherInvitation.update({
      where: { id: first.body.data.invitation.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const second = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Replacement Teacher", email, expiresInHours: 24 });
    expect(second.status).toBe(201);

    const duplicate = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Replacement Teacher", email, expiresInHours: 24 });
    expect(duplicate.status).toBe(409);
  });

  it("denies non-admin invitation and cross-institution teacher access", async () => {
    const denied = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ name: "Other Teacher", email: `other-${Date.now()}@example.com`, expiresInHours: 24 });
    expect(denied.status).toBe(403);

    const cross = await request(app)
      .get("/api/admin/teachers")
      .set("Authorization", `Bearer ${adminBToken}`);
    expect(cross.status).toBe(200);
    expect(cross.body.data.teachers.some((teacher: { email: string }) => teacher.email === invitedEmail)).toBe(false);
  });

  it("rejects invalid, expired and revoked tokens", async () => {
    const invalid = await request(app)
      .post("/api/auth/activate-teacher/preview")
      .send({ invitationToken: "not-a-real-token" });
    expect(invalid.status).toBe(200);
    expect(invalid.body.data.status).toBe("INVALID");

    await prisma.teacherInvitation.update({
      where: { id: invitationId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await request(app)
      .post("/api/auth/activate-teacher/preview")
      .send({ invitationToken });
    expect(expired.body.data.status).toBe("EXPIRED");

    await prisma.teacherInvitation.update({
      where: { id: invitationId },
      data: { expiresAt: new Date(Date.now() + 60_000), revokedAt: new Date() },
    });
    const revoked = await request(app)
      .post("/api/auth/activate-teacher/preview")
      .send({ invitationToken });
    expect(revoked.body.data.status).toBe("REVOKED");

    const revokedActivate = await request(app)
      .post("/api/auth/activate-teacher")
      .send({ invitationToken, username: `revoked_${Date.now()}`, password: "Teacher123!" });
    expect(revokedActivate.status).toBe(403);
  });

  it("activates a teacher transactionally with the correct role and school", async () => {
    await prisma.teacherInvitation.update({
      where: { id: invitationId },
      data: {
        revokedAt: null,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        openInvitationKey: `${schoolA.school.id}:${invitedEmail}`,
      },
    });
    const username = `activated_${Date.now()}`;
    const activation = await request(app)
      .post("/api/auth/activate-teacher")
      .send({ invitationToken, username, password: "Teacher123!" });
    expect(activation.status).toBe(201);
    expect(activation.body.data.user.role).toBe("TEACHER");
    expect(activation.body.data.user.schoolId).toBe(schoolA.school.id);
    expect(activation.body.data.user.email).toBe(invitedEmail);

    const replay = await request(app)
      .post("/api/auth/activate-teacher")
      .send({ invitationToken, username: `replay_${Date.now()}`, password: "Teacher123!" });
    expect(replay.status).toBe(409);

    const created = await prisma.user.findUnique({
      where: { schoolId_username: { schoolId: schoolA.school.id, username } },
    });
    expect(created?.role).toBe("TEACHER");
    expect(created?.status).toBe("ACTIVE");
  });

  it("denies and then allows program access according to assignment", async () => {
    const teacher = await prisma.user.findUnique({
      where: { schoolId_email: { schoolId: schoolA.school.id, email: invitedEmail } },
      select: { id: true, username: true },
    });
    expect(teacher).not.toBeNull();

    const assigned = await createAssignedProgram(
      schoolA.school.id,
      teacher!.id,
      adminA.id,
      `Provisioned Teacher Program ${Date.now()}`,
    );
    programId = assigned.program.id;

    const token = signToken({
      userId: teacher!.id,
      schoolId: schoolA.school.id,
      role: "TEACHER",
      username: teacher!.username,
    });
    await prisma.teacherProgramAssignment.delete({
      where: { id_schoolId: { id: assigned.assignment.id, schoolId: schoolA.school.id } },
    });
    const beforeAssignment = await request(app)
      .get(`/api/programs/${programId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(beforeAssignment.status).toBe(403);

    const assignment = await request(app)
      .post(`/api/admin/programs/${programId}/assignments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teacherId: teacher!.id });
    expect(assignment.status).toBe(201);

    const afterAssignment = await request(app)
      .get(`/api/programs/${programId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(afterAssignment.status).toBe(200);
  });

  it("allows activation to win against revocation and blocks later revocation", async () => {
    const email = `activation-race-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Activation Race", email, expiresInHours: 24 });
    expect(invited.status).toBe(201);
    const token = invited.body.data.token;
    const invitationId = invited.body.data.invitation.id;

    const activation = await request(app)
      .post("/api/auth/activate-teacher")
      .send({ invitationToken: token, username: `race_activate_${Date.now()}`, password: "Teacher123!" });
    expect(activation.status).toBe(201);

    const revoke = await request(app)
      .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({});
    expect(revoke.status).toBe(409);
  });

  it("allows revocation to win against activation and blocks activation", async () => {
    const email = `revocation-race-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Revocation Race", email, expiresInHours: 24 });
    expect(invited.status).toBe(201);
    const token = invited.body.data.token;
    const invitationId = invited.body.data.invitation.id;

    const revoke = await request(app)
      .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({});
    expect(revoke.status).toBe(200);

    const activation = await request(app)
      .post("/api/auth/activate-teacher")
      .send({ invitationToken: token, username: `race_revoke_${Date.now()}`, password: "Teacher123!" });
    expect(activation.status).toBe(403);
  });

  it("runs activation and revocation concurrently and leaves only one consistent winner", async () => {
    const email = `concurrent-race-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Concurrent Race", email, expiresInHours: 24 });
    expect(invited.status).toBe(201);
    const token = invited.body.data.token;
    const invitationId = invited.body.data.invitation.id;

    const [activationResult, revocationResult] = await Promise.all([
      request(app)
        .post("/api/auth/activate-teacher")
        .send({
          invitationToken: token,
          username: `concurrent_race_${Date.now()}`,
          password: "Teacher123!",
        }),
      request(app)
        .post(`/api/admin/teachers/invitations/${invitationId}/revoke`)
        .set("Authorization", `Bearer ${adminAToken}`)
        .send({}),
    ]);

    const activationWon = activationResult.status === 201;
    const revocationWon = revocationResult.status === 200;
    expect(activationWon !== revocationWon).toBe(true);
    expect(activationWon || revocationWon).toBe(true);

    if (activationWon) {
      expect(revocationResult.status).toBe(409);
    } else {
      expect(revocationWon).toBe(true);
      expect([403, 409]).toContain(activationResult.status);
    }

    const finalInvitation = await prisma.teacherInvitation.findUnique({
      where: { id: invitationId },
      select: { redeemedAt: true, revokedAt: true, openInvitationKey: true, activatedUserId: true },
    });
    expect(finalInvitation).not.toBeNull();
    expect(finalInvitation!.redeemedAt !== null && finalInvitation!.revokedAt !== null).toBe(false);

    const teacherCount = await prisma.user.count({
      where: { schoolId: schoolA.school.id, email: { equals: email, mode: "insensitive" }, role: "TEACHER" },
    });

    if (activationWon) {
      expect(teacherCount).toBe(1);
      expect(finalInvitation!.redeemedAt).not.toBeNull();
      expect(finalInvitation!.revokedAt).toBeNull();
      expect(finalInvitation!.openInvitationKey).toBeNull();
      expect(finalInvitation!.activatedUserId).not.toBeNull();

      const teacher = await prisma.user.findFirst({
        where: { schoolId: schoolA.school.id, email: { equals: email, mode: "insensitive" }, role: "TEACHER" },
        select: { id: true },
      });
      expect(finalInvitation!.activatedUserId).toBe(teacher!.id);
    } else {
      expect(teacherCount).toBe(0);
      expect(finalInvitation!.redeemedAt).toBeNull();
      expect(finalInvitation!.revokedAt).not.toBeNull();
      expect(finalInvitation!.openInvitationKey).toBeNull();
      expect(finalInvitation!.activatedUserId).toBeNull();
    }
  });

  it("runs a real activation race with exactly one successful account", async () => {
    const email = `ten-race-${Date.now()}@example.com`;
    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Ten Race", email, expiresInHours: 24 });
    expect(invited.status).toBe(201);

    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        request(app)
          .post("/api/auth/activate-teacher")
          .send({
            invitationToken: invited.body.data.token,
            username: `ten_race_${Date.now()}_${index}`,
            password: "Teacher123!",
          }),
      ),
    );
    expect(attempts.filter((response) => response.status === 201)).toHaveLength(1);
    expect(attempts.filter((response) => response.status === 409).length).toBeGreaterThanOrEqual(9);

    const accounts = await prisma.user.count({
      where: { schoolId: schoolA.school.id, email: { equals: email, mode: "insensitive" }, role: "TEACHER" },
    });
    expect(accounts).toBe(1);

    const createdTeacher = await prisma.user.findFirst({
      where: { schoolId: schoolA.school.id, email: { equals: email, mode: "insensitive" }, role: "TEACHER" },
      select: { id: true },
    });
    expect(createdTeacher).not.toBeNull();

    const redeemedInvitation = await prisma.teacherInvitation.findUnique({
      where: { id: invited.body.data.invitation.id },
      select: { redeemedAt: true, revokedAt: true, openInvitationKey: true, activatedUserId: true },
    });
    expect(redeemedInvitation?.redeemedAt).not.toBeNull();
    expect(redeemedInvitation?.revokedAt).toBeNull();
    expect(redeemedInvitation?.openInvitationKey).toBeNull();
    expect(redeemedInvitation?.activatedUserId).toBe(createdTeacher!.id);
  });

  it("runs real concurrent invitation creation with exactly one success", async () => {
    const email = `concurrent-${Date.now()}@example.com`;
    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        request(app)
          .post("/api/admin/teachers/invitations")
          .set("Authorization", `Bearer ${adminAToken}`)
          .send({ name: `Concurrent ${index}`, email, expiresInHours: 24 }),
      ),
    );
    expect(attempts.filter((response) => response.status === 201)).toHaveLength(1);
    expect(attempts.filter((response) => response.status === 409).length).toBeGreaterThanOrEqual(9);
  });

  it("detects mixed-case email and username duplicates", async () => {
    const existingEmail = `Mixed-${Date.now()}@Example.com`;
    const existingUsername = `MixedUser${Date.now()}`;
    await prisma.user.create({
      data: {
        schoolId: schoolA.school.id,
        name: "Mixed Case",
        username: existingUsername,
        email: existingEmail,
        passwordHash: hashPassword("Teacher123!"),
        role: "TEACHER",
        status: "ACTIVE",
      },
    });

    const duplicateEmail = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Duplicate", email: existingEmail.toLowerCase(), expiresInHours: 24 });
    expect(duplicateEmail.status).toBe(409);

    const invited = await request(app)
      .post("/api/admin/teachers/invitations")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: "Username Duplicate", email: `username-${Date.now()}@example.com`, expiresInHours: 24 });
    expect(invited.status).toBe(201);

    const activation = await request(app)
      .post("/api/auth/activate-teacher")
      .send({
        invitationToken: invited.body.data.token,
        username: existingUsername.toLowerCase(),
        password: "Teacher123!",
      });
    expect(activation.status).toBe(409);

    const usernameMatches = await prisma.user.findMany({
      where: {
        schoolId: schoolA.school.id,
        username: { equals: existingUsername, mode: "insensitive" },
      },
      select: { id: true },
    });
    expect(usernameMatches.length).toBeGreaterThanOrEqual(1);
  });

  it("does not return tokens in listings or audit metadata and applies public security headers", async () => {
    const listed = await request(app)
      .get("/api/admin/teachers")
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain("tokenHash");

    const preview = await request(app)
      .post("/api/auth/activate-teacher/preview")
      .send({ invitationToken: "missing-token" });
    expect(preview.headers["cache-control"]).toContain("no-store");
    expect(preview.headers["referrer-policy"]).toBe("no-referrer");

    const audit = await prisma.auditLog.findMany({
      where: { schoolId: schoolA.school.id, entityType: { in: ["TEACHER_INVITATION", "TEACHER_ACTIVATION"] } },
      select: { metadata: true },
    });
    expect(JSON.stringify(audit)).not.toContain(invitationToken);
  });

  it("denies suspended activated teachers", async () => {
    const teacher = await prisma.user.findFirst({
      where: { schoolId: schoolA.school.id, email: { equals: invitedEmail, mode: "insensitive" }, role: "TEACHER" },
      select: { id: true },
    });
    expect(teacher).not.toBeNull();

    await prisma.user.update({
      where: { id: teacher!.id },
      data: { status: "SUSPENDED" },
    });
    const token = signToken({
      userId: teacher!.id,
      schoolId: schoolA.school.id,
      role: "TEACHER",
      username: "suspended_teacher",
    });
    const denied = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(denied.status).toBe(401);
  });
});
