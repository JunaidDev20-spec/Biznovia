import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "crypto";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import {
  cleanupSecondSchool,
  createAssignedProgram,
  createSchoolAdmin,
  createSecondSchool,
  emailFor,
} from "./helpers.js";

async function login(email: string, password: string) {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

describe("institution student roster and activation", () => {
  let schoolAId = "";
  let schoolBId = "";
  let adminAToken = "";
  let adminAId = "";
  let teacherAToken = "";
  let teacherAId = "";
  let adminBToken = "";
  let programId = "";
  let unassignedProgramId = "";
  let cohortId = "";
  let teamId = "";

  async function createRosterRecord(studentCode: string) {
    const response = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ studentCode, fullName: "Roster Test Student", classGrade: "10", email: `${studentCode.toLowerCase()}@example.test` });
    expect(response.status).toBe(201);
    return response.body.data.id as string;
  }

  async function issueRosterInvitation(institutionStudentId: string) {
    const response = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [institutionStudentId], programId, cohortId, teamId });
    expect(response.status).toBe(201);
    return response.body.data.invitations[0] as {
      invitation: { id: string };
      token: string;
    };
  }

  beforeAll(async () => {
    const schoolA = await createSecondSchool();
    schoolAId = schoolA.school.id;
    teacherAId = schoolA.teacher.id;
    teacherAToken = await login(schoolA.teacher.email, "teacherB123");

    const adminA = await createSchoolAdmin(schoolAId, "roster-admin");
    adminAId = adminA.id;
    adminAToken = await login(adminA.email, adminA.password);

    const schoolB = await createSecondSchool();
    schoolBId = schoolB.school.id;
    const adminB = await createSchoolAdmin(schoolBId, "roster-admin-b");
    adminBToken = await login(adminB.email, adminB.password);

    const assigned = await createAssignedProgram(schoolAId, teacherAId, adminAId, "Roster Program");
    programId = assigned.program.id;

    const unassigned = await createAssignedProgram(schoolAId, adminAId, adminAId, "Unassigned Program");
    unassignedProgramId = unassigned.program.id;

    const cohort = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: `Roster Cohort ${Date.now()}` });
    expect(cohort.status).toBe(201);
    cohortId = cohort.body.data.id;

    const team = await request(app)
      .post(`/api/cohorts/${cohortId}/teams`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: `Roster Team ${Date.now()}` });
    expect(team.status).toBe(201);
    teamId = team.body.data.id;
  });

  afterAll(async () => {
    await cleanupSecondSchool(schoolAId);
    await cleanupSecondSchool(schoolBId);
  });

  it("returns the institution roster list response contract to admins", async () => {
    const studentCode = `LIST-${Date.now()}`;
    await createRosterRecord(studentCode);
    await createRosterRecord(`${studentCode}-2`);
    const response = await request(app)
      .get("/api/admin/students?page=2&pageSize=1")
      .set("Authorization", `Bearer ${adminAToken}`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(false);
    expect(response.body.data).toEqual(expect.objectContaining({
      students: [expect.objectContaining({ studentCode: expect.any(String) })],
      total: 2,
    }));
  });

  it("allows an admin to create a roster record but denies cross-school and teacher mutation", async () => {
    const created = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ studentCode: `ID-${Date.now()}`, fullName: "Roster Student", classGrade: "10", section: "A", email: `roster-${Date.now()}@example.test` });
    expect(created.status).toBe(201);

    const updated = await request(app)
      .patch(`/api/admin/students/${created.body.data.id}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ fullName: "Updated Roster Student", classGrade: "11", email: "updated@example.test" });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toEqual(expect.objectContaining({
      fullName: "Updated Roster Student",
      classGrade: "11",
      email: "updated@example.test",
    }));

    const crossSchoolUpdate = await request(app)
      .patch(`/api/admin/students/${created.body.data.id}`)
      .set("Authorization", `Bearer ${adminBToken}`)
      .send({ fullName: "Cross-school mutation" });
    expect(crossSchoolUpdate.status).toBe(404);

    const duplicate = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ studentCode: created.body.data.studentCode, fullName: "Duplicate", classGrade: "10", email: "duplicate@example.test" });
    expect(duplicate.status).toBe(409);

    const teacherCreate = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ studentCode: "TEACHER-ATTEMPT", fullName: "Not Allowed", classGrade: "10" });
    expect(teacherCreate.status).toBe(403);

    const crossSchool = await request(app)
      .get(`/api/admin/students/${created.body.data.id}`)
      .set("Authorization", `Bearer ${adminBToken}`);
    expect(crossSchool.status).toBe(404);
  });

  it("counts active institution roster records and active-year programs on the dashboard", async () => {
    const rosterStudent = await createRosterRecord(`DASH-${Date.now()}`);
    const deactivate = await request(app)
      .patch(`/api/admin/students/${rosterStudent}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "INACTIVE" });
    expect(deactivate.status).toBe(200);

    const [activeStudents, activeTeachers, activeYear] = await Promise.all([
      prisma.institutionStudent.count({ where: { schoolId: schoolAId, status: "ACTIVE" } }),
      prisma.user.count({ where: { schoolId: schoolAId, role: "TEACHER", status: "ACTIVE" } }),
      prisma.academicYear.findFirst({ where: { schoolId: schoolAId, status: "ACTIVE" }, select: { id: true } }),
    ]);
    const activeYearPrograms = activeYear
      ? await prisma.enterpriseProgram.count({ where: { schoolId: schoolAId, academicYearId: activeYear.id, status: "ACTIVE" } })
      : 0;
    const response = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminAToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(expect.objectContaining({
      students: activeStudents,
      teachers: activeTeachers,
      activePrograms: activeYearPrograms,
    }));
  });

  it("denies program enrollment to an active student account without an active roster record", async () => {
    const username = `unrostered_${Date.now()}`;
    const student = await prisma.user.create({
      data: {
        schoolId: schoolAId,
        name: "Unrostered Student",
        username,
        email: emailFor(username),
        passwordHash: hashPassword("studentPassword123"),
        role: "STUDENT",
      },
      select: { id: true },
    });
    const listedStudents = await request(app)
      .get(`/api/admin/programs/${programId}/students`)
      .set("Authorization", `Bearer ${adminAToken}`);
    const response = await request(app)
      .post(`/api/admin/programs/${programId}/enrollments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ studentId: student.id });

    expect(listedStudents.status).toBe(200);
    expect(listedStudents.body.data.some((candidate: { id: string }) => candidate.id === student.id)).toBe(false);
    expect(response.status).toBe(403);
    expect(response.body.error.message).toMatch(/active institution roster record/);
    expect(await prisma.programEnrollment.count({
      where: { schoolId: schoolAId, programId, studentId: student.id },
    })).toBe(0);
  });

  it("authorizes only assigned programs and matching cohort teams", async () => {
    const record = await prisma.institutionStudent.create({
      data: {
        schoolId: schoolAId,
        studentCode: `AUTH-${Date.now()}`,
        studentCodeKey: `auth-${Date.now()}`,
        fullName: "Authorization Student",
        classGrade: "11",
      },
    });

    const forbiddenProgram = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [record.id], programId: unassignedProgramId, cohortId });
    expect(forbiddenProgram.status).toBe(403);

    const invalidTeam = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [record.id], programId, cohortId, teamId: "00000000-0000-4000-8000-000000000000" });
    expect(invalidTeam.status).toBe(404);

    const authorized = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [record.id], programId, cohortId, teamId });
    expect(authorized.status).toBe(201);
    expect(authorized.body.data.invitations).toHaveLength(1);
  });

  it("does not expose an active program to a student without an enrollment", async () => {
    const record = await prisma.institutionStudent.create({
      data: {
        schoolId: schoolAId,
        studentCode: `UNENROLLED-${Date.now()}`,
        studentCodeKey: `unenrolled-${Date.now()}`,
        fullName: "Unenrolled Student",
        classGrade: "10",
      },
    });
    const invitation = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [record.id], programId, cohortId, teamId });
    expect(invitation.status).toBe(201);

    const username = `unenrolled_${Date.now()}`;
    const activation = await request(app)
      .post("/api/auth/activate-student")
      .send({
        invitationToken: invitation.body.data.invitations[0].token,
        username,
        email: emailFor(username),
        password: "activationPassword123",
      });
    expect(activation.status).toBe(201);
    const studentToken = activation.body.data.token as string;

    const list = await request(app)
      .get("/api/programs")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.map((item: { id: string }) => item.id)).toContain(programId);
    expect(list.body.data.map((item: { id: string }) => item.id)).not.toContain(unassignedProgramId);

    const detail = await request(app)
      .get(`/api/programs/${unassignedProgramId}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(detail.status).toBe(403);
  });

  it("rejects cross-school roster authorization and activates only through a valid invitation", async () => {
    const recordB = await prisma.institutionStudent.create({
      data: {
        schoolId: schoolBId,
        studentCode: `OTHER-${Date.now()}`,
        studentCodeKey: `other-${Date.now()}`,
        fullName: "Other School Student",
        classGrade: "12",
      },
    });

    const crossSchool = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [recordB.id], programId, cohortId });
    expect(crossSchool.status).toBe(404);

    const recordA = await prisma.institutionStudent.create({
      data: {
        schoolId: schoolAId,
        studentCode: `ACT-${Date.now()}`,
        studentCodeKey: `act-${Date.now()}`,
        fullName: "Activation Student",
        classGrade: "12",
      },
    });
    const invitation = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ institutionStudentIds: [recordA.id], programId, cohortId, teamId });
    expect(invitation.status).toBe(201);
    const token = invitation.body.data.invitations[0].token as string;

    const preview = await request(app).get(`/api/auth/register-student/preview?token=${encodeURIComponent(token)}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.status).toBe("VALID");

    const username = `activated_${Date.now()}`;
    const activation = await request(app)
      .post("/api/auth/activate-student")
      .send({
        invitationToken: token,
        username,
        email: emailFor(username),
        password: "activationPassword123",
        institutionStudentId: recordB.id,
      });
    expect(activation.status).toBe(201);
    expect(activation.body.data.token).toBeTruthy();
    const linkedRosterRecord = await prisma.institutionStudent.findUniqueOrThrow({
      where: { id_schoolId: { id: recordA.id, schoolId: schoolAId } },
      select: { userId: true },
    });
    expect(linkedRosterRecord.userId).toBe(activation.body.data.user.id);
    const untouchedRosterRecord = await prisma.institutionStudent.findUniqueOrThrow({
      where: { id_schoolId: { id: recordB.id, schoolId: schoolBId } },
      select: { userId: true },
    });
    expect(untouchedRosterRecord.userId).toBeNull();

    const replay = await request(app)
      .post("/api/auth/activate-student")
      .send({ invitationToken: token, username: `${username}2`, email: emailFor(`${username}2`), password: "activationPassword123" });
    expect([409, 403]).toContain(replay.status);
  });

  it("enforces roster status on existing sessions without overriding account suspension", async () => {
    const rosterId = await createRosterRecord(`ACCESS-${Date.now()}`);
    const invitation = await issueRosterInvitation(rosterId);
    const username = `roster_access_${Date.now()}`;
    const activation = await request(app)
      .post("/api/auth/activate-student")
      .send({
        invitationToken: invitation.token,
        username,
        email: emailFor(username),
        password: "activationPassword123",
      });
    expect(activation.status).toBe(201);
    const studentToken = activation.body.data.token as string;
    const studentId = activation.body.data.user.id as string;
    const me = () => request(app).get("/api/auth/me").set("Authorization", `Bearer ${studentToken}`);
    const teamAccess = () => request(app)
      .get("/api/students/me/team")
      .set("Authorization", `Bearer ${studentToken}`);

    expect((await me()).status).toBe(200);
    expect((await teamAccess()).status).toBe(200);

    const deactivate = await request(app)
      .patch(`/api/admin/students/${rosterId}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "INACTIVE" });
    expect(deactivate.status).toBe(200);
    expect((await me()).status).toBe(403);
    expect((await teamAccess()).status).toBe(403);

    const crossInstitutionReactivate = await request(app)
      .patch(`/api/admin/students/${rosterId}`)
      .set("Authorization", `Bearer ${adminBToken}`)
      .send({ status: "ACTIVE" });
    expect(crossInstitutionReactivate.status).toBe(404);
    const unchangedRoster = await prisma.institutionStudent.findUniqueOrThrow({
      where: { id_schoolId: { id: rosterId, schoolId: schoolAId } },
      select: { status: true },
    });
    expect(unchangedRoster.status).toBe("INACTIVE");
    expect((await me()).status).toBe(403);

    await prisma.user.update({ where: { id: studentId }, data: { status: "SUSPENDED" } });
    expect((await me()).status).toBe(401);

    const reactivateRoster = await request(app)
      .patch(`/api/admin/students/${rosterId}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });
    expect(reactivateRoster.status).toBe(200);
    expect((await me()).status).toBe(401);

    await prisma.user.update({ where: { id: studentId }, data: { status: "ACTIVE" } });
    expect((await me()).status).toBe(200);

    await prisma.user.update({ where: { id: studentId }, data: { status: "SUSPENDED" } });
    expect((await me()).status).toBe(401);
    const deactivateSuspended = await request(app)
      .patch(`/api/admin/students/${rosterId}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "INACTIVE" });
    expect(deactivateSuspended.status).toBe(200);
    expect((await me()).status).toBe(401);

    const reactivateSuspendedRoster = await request(app)
      .patch(`/api/admin/students/${rosterId}`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });
    expect(reactivateSuspendedRoster.status).toBe(200);
    expect((await me()).status).toBe(401);
  });

  it("blocks generic invitation creation and redemption without creating a student account", async () => {
    const studentInvitationsBefore = await prisma.studentInvitation.count({ where: { schoolId: schoolAId } });
    const programInvitationsBefore = await prisma.programInvitation.count({ where: { schoolId: schoolAId } });

    const genericProgram = await request(app)
      .post(`/api/programs/${programId}/invitations`)
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ cohortId, teamId });
    expect(genericProgram.status).toBe(400);

    const adminProgram = await request(app)
      .post(`/api/admin/programs/${programId}/invitations`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ cohortId, teamId });
    expect(adminProgram.status).toBe(409);

    const genericCohort = await request(app)
      .post(`/api/cohorts/${cohortId}/invitations`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teamId });
    expect(genericCohort.status).toBe(409);
    expect(await prisma.studentInvitation.count({ where: { schoolId: schoolAId } })).toBe(studentInvitationsBefore);
    expect(await prisma.programInvitation.count({ where: { schoolId: schoolAId } })).toBe(programInvitationsBefore);

    const legacyProgramToken = `legacy-program-${Date.now()}`;
    const legacyCohortToken = `legacy-cohort-${Date.now()}`;
    await prisma.programInvitation.create({
      data: {
        schoolId: schoolAId,
        programId,
        cohortId,
        createdById: teacherAId,
        tokenHash: crypto.createHash("sha256").update(legacyProgramToken).digest("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await prisma.studentInvitation.create({
      data: {
        schoolId: schoolAId,
        cohortId,
        createdById: adminAId,
        tokenHash: crypto.createHash("sha256").update(legacyCohortToken).digest("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const registrationAttempts: Array<[string, string]> = [
      [legacyProgramToken, `legacy_program_${Date.now()}`],
      [legacyCohortToken, `legacy_cohort_${Date.now()}`],
    ];
    for (const [token, username] of registrationAttempts) {
      const registration = await request(app)
        .post("/api/auth/register-student")
        .send({
          invitationToken: token,
          name: "Unrostered Student",
          username,
          email: emailFor(username),
          password: "activationPassword123",
        });
      expect(registration.status).toBe(403);
      expect(
        await prisma.user.findUnique({
          where: { schoolId_username: { schoolId: schoolAId, username } },
        }),
      ).toBeNull();
    }
  });

  it("rejects expired and revoked roster invitations without linking the record", async () => {
    const expiredStudentId = await createRosterRecord(`EXP-${Date.now()}`);
    const expiredInvitation = await issueRosterInvitation(expiredStudentId);
    await prisma.programInvitation.update({
      where: { id: expiredInvitation.invitation.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await request(app)
      .post("/api/auth/activate-student")
      .send({
        invitationToken: expiredInvitation.token,
        username: `expired_${Date.now()}`,
        email: emailFor(`expired_${Date.now()}`),
        password: "activationPassword123",
      });
    expect(expired.status).toBe(403);

    const revokedStudentId = await createRosterRecord(`REV-${Date.now()}`);
    const revokedInvitation = await issueRosterInvitation(revokedStudentId);
    const revoke = await request(app)
      .post(`/api/teacher/student-authorizations/${revokedInvitation.invitation.id}/revoke`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(revoke.status).toBe(200);
    const revoked = await request(app)
      .post("/api/auth/activate-student")
      .send({
        invitationToken: revokedInvitation.token,
        username: `revoked_${Date.now()}`,
        email: emailFor(`revoked_${Date.now()}`),
        password: "activationPassword123",
      });
    expect(revoked.status).toBe(403);

    const records = await prisma.institutionStudent.findMany({
      where: { schoolId: schoolAId, id: { in: [expiredStudentId, revokedStudentId] } },
      select: { userId: true },
    });
    expect(records.every((record) => record.userId === null)).toBe(true);
  });
});
