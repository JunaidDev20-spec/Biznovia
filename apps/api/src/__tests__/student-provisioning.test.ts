import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

const sendMail = vi.fn(async (_message: unknown) => ({ messageId: "test-message" }));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail })),
  },
}));

import app from "../app.js";
import prisma from "../lib/prisma.js";
import {
  createAssignedProgram,
  cleanupSecondSchool,
  createSchoolAdmin,
  createSecondSchool,
} from "./helpers.js";
async function login(email: string, password: string) {
  const response = await request(app).post("/api/auth/login").send({ email, password });
  expect(response.status).toBe(200);
  return response.body.data.token as string;
}

describe("automated student credential provisioning", () => {
  let schoolId = "";
  let adminToken = "";
  let adminId = "";
  let teacherToken = "";
  let teacherId = "";
  let rosterId = "";
  let studentCode = "";
  let assignedProgramId = "";
  let cohortId = "";

  beforeAll(async () => {
    const school = await createSecondSchool();
    schoolId = school.school.id;
    teacherId = school.teacher.id;
    teacherToken = await login(school.teacher.email, "teacherB123");
    const admin = await createSchoolAdmin(schoolId, "credential-admin");
    adminId = admin.id;
    adminToken = await login(admin.email, admin.password);
    const assigned = await createAssignedProgram(schoolId, teacherId, adminId, "Credential Provisioning Program");
    assignedProgramId = assigned.program.id;
    const cohort = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: `Credential Cohort ${Date.now()}` });
    expect(cohort.status).toBe(201);
    cohortId = cohort.body.data.id as string;

    studentCode = `CRED-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode,
        studentCodeKey: studentCode.toLowerCase(),
        fullName: "Credential Student",
        classGrade: "10",
        email: "credential.student@example.test",
      },
    });
    rosterId = roster.id;
  });

  afterAll(async () => {
    await cleanupSecondSchool(schoolId);
  });

  it("requires a valid email on Admin roster creation and rejects invalid or missing import emails", async () => {
    const missingEmail = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ studentCode: `NOEMAIL-${Date.now()}`, fullName: "No Email", classGrade: "10" });
    expect(missingEmail.status).toBe(400);

    const invalidEmail = await request(app)
      .post("/api/admin/students")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        studentCode: `BADEMAIL-${Date.now()}`,
        fullName: "Bad Email",
        classGrade: "10",
        email: "not-an-email",
      });
    expect(invalidEmail.status).toBe(400);

    const csv = [
      "studentId,fullName,classGrade,section,email",
      "MISSING-CSV,Missing CSV,10,A,",
      "INVALID-CSV,Invalid CSV,10,A,not-an-email",
    ].join("\n");
    const imported = await request(app)
      .post("/api/admin/students/import")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ csv });
    expect(imported.status).toBe(201);
    expect(imported.body.data.createdCount).toBe(0);
    expect(imported.body.data.rejected).toEqual(expect.arrayContaining([
      expect.objectContaining({ studentCode: "MISSING-CSV", message: "Personal email is required" }),
      expect.objectContaining({ studentCode: "INVALID-CSV", message: "Email is not valid" }),
    ]));
    expect(await prisma.institutionStudent.count({
      where: { schoolId, studentCode: { in: ["MISSING-CSV", "INVALID-CSV"] } },
    })).toBe(0);

    for (const [label, email] of [["MISSING", null], ["INVALID", "not-an-email"]] as const) {
      const code = `LEGACY-${label}-${Date.now()}`;
      const legacy = await prisma.institutionStudent.create({
        data: {
          schoolId,
          studentCode: code,
          studentCodeKey: code.toLowerCase(),
          fullName: `Legacy ${label}`,
          classGrade: "10",
          email,
        },
      });
      const provision = await request(app)
        .post(`/api/admin/students/${legacy.id}/provision`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(provision.status).toBe(400);
      expect(provision.body.error.message).toMatch(/email/i);
    }
  });

  it("keeps invitation generation separate from account provisioning and credential delivery", async () => {
    const code = `INVITE-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code,
        studentCodeKey: code.toLowerCase(),
        fullName: "Invitation Only Student",
        classGrade: "10",
        email: "invitation.only@example.test",
      },
    });
    sendMail.mockClear();

    const invitation = await request(app)
      .post("/api/teacher/student-authorizations")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        institutionStudentIds: [roster.id],
        programId: assignedProgramId,
        cohortId,
      });

    expect(invitation.status).toBe(201);
    expect(invitation.body.data.invitations).toHaveLength(1);
    expect(sendMail).not.toHaveBeenCalled();
    expect((await prisma.institutionStudent.findUnique({ where: { id_schoolId: { id: roster.id, schoolId } } }))?.userId).toBeNull();
  });

  it("allows only assigned Teachers to provision roster accounts", async () => {
    const code = `TEACHER-PROVISION-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code,
        studentCodeKey: code.toLowerCase(),
        fullName: "Teacher Provision Student",
        classGrade: "10",
        email: "teacher.provision@example.test",
      },
    });
    const unassigned = await createAssignedProgram(schoolId, adminId, adminId, "Unassigned Provision Program");
    const denied = await request(app)
      .post("/api/teacher/students/provision")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ institutionStudentIds: [roster.id], programId: unassigned.program.id, cohortId });
    expect(denied.status).toBe(403);
    expect((await prisma.institutionStudent.findUnique({ where: { id_schoolId: { id: roster.id, schoolId } } }))?.userId).toBeNull();

    sendMail.mockClear();
    const allowed = await request(app)
      .post("/api/teacher/students/provision")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ institutionStudentIds: [roster.id], programId: assignedProgramId, cohortId });
    expect(allowed.status).toBe(201);
    expect(allowed.body.data).toEqual(expect.objectContaining({
      createdCount: 1,
      emailSentCount: 1,
      emailFailedCount: 0,
    }));
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it("creates a Student-ID account and sends a mocked credential email", async () => {
    sendMail.mockClear();
    process.env.SMTP_HOST = "smtp.gmail.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "test@example.test";
    process.env.SMTP_PASS = "test-app-password";
    process.env.SMTP_FROM = "Biznovia <test@example.test>";

    const response = await request(app)
      .post(`/api/admin/students/${rosterId}/provision`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(expect.objectContaining({
      accountCreated: true,
      emailStatus: "SENT",
      studentId: studentCode,
    }));
    expect(sendMail).toHaveBeenCalledTimes(1);

    const mail = sendMail.mock.calls[0]?.[0] as unknown as { to: string; text: string; subject: string };
    expect(mail.to).toBe("credential.student@example.test");
    expect(mail.subject).toBe("Your Biznovia Student Account Credentials");
    expect(mail.text).toContain(studentCode);

    const passwordMatch = mail.text.match(/Temporary Password: ([^\n]+)/);
    expect(passwordMatch).not.toBeNull();
    const temporaryPassword = passwordMatch![1];

    const login = await request(app).post("/api/auth/login").send({
      identifier: studentCode,
      password: temporaryPassword,
    });
    expect(login.status).toBe(200);
    expect(login.body.data.user.mustChangePassword).toBe(true);

    const token = login.body.data.token as string;
    const blocked = await request(app)
      .get("/api/students/me/team")
      .set("Authorization", `Bearer ${token}`);
    expect(blocked.status).toBe(403);

    const resend = await request(app)
      .post(`/api/admin/students/${rosterId}/credential-email/resend`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(resend.status).toBe(200);
    expect(resend.body.data.status).toBe("SENT");

    const profile = await request(app)
      .get("/api/students/me/profile")
      .set("Authorization", `Bearer ${token}`);
    expect(profile.status).toBe(200);
    expect(profile.body.data).toEqual(expect.objectContaining({
      studentId: studentCode,
      mustChangePassword: true,
    }));

    const changed = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({
        currentPassword: temporaryPassword,
        newPassword: "NewSecurePassword123!",
        confirmPassword: "NewSecurePassword123!",
      });
    expect(changed.status).toBe(200);

    const oldPassword = await request(app).post("/api/auth/login").send({
      identifier: studentCode,
      password: temporaryPassword,
    });
    expect(oldPassword.status).toBe(401);

    const deliveryCount = await prisma.studentCredentialDelivery.count({
      where: { schoolId, institutionStudentId: rosterId },
    });
    expect(deliveryCount).toBe(0);
  });

  it("records SMTP failure, retries the same temporary credential, and prevents duplicate provisioning", async () => {
    const code = `SMTP-FAIL-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code,
        studentCodeKey: code.toLowerCase(),
        fullName: "SMTP Failure Student",
        classGrade: "10",
        email: "smtp.failure@example.test",
      },
    });
    sendMail.mockReset();
    sendMail.mockRejectedValueOnce(new Error("mock SMTP failure"));

    const provisioned = await request(app)
      .post(`/api/admin/students/${roster.id}/provision`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(provisioned.status).toBe(201);
    expect(provisioned.body.data.emailStatus).toBe("FAILED");
    expect(await prisma.studentCredentialDelivery.findUnique({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      select: { status: true },
    })).toEqual({ status: "FAILED" });

    const failedMail = sendMail.mock.calls[0]?.[0] as unknown as { text: string };
    const firstPassword = failedMail.text.match(/Temporary Password: ([^\n]+)/)?.[1];
    expect(firstPassword).toBeTruthy();

    sendMail.mockResolvedValueOnce({ messageId: "retry-message" });
    const resent = await request(app)
      .post(`/api/admin/students/${roster.id}/credential-email/resend`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(resent.status).toBe(200);
    expect(resent.body.data.status).toBe("SENT");
    const retryMail = sendMail.mock.calls[1]?.[0] as unknown as { text: string };
    expect(retryMail.text.match(/Temporary Password: ([^\n]+)/)?.[1]).toBe(firstPassword);

    sendMail.mockClear();
    const duplicate = await request(app)
      .post(`/api/admin/students/${roster.id}/provision`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(duplicate.status).toBe(409);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("reports missing SMTP configuration and SMTP authentication failures with sanitized errors", async () => {
    const code1 = `SMTP-MISSING-${Date.now()}`;
    const roster1 = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code1,
        studentCodeKey: code1.toLowerCase(),
        fullName: "Missing Config Student",
        classGrade: "10",
        email: "missing.config@example.test",
      },
    });

    const prevHost = process.env.SMTP_HOST;
    const prevPass = process.env.SMTP_PASS;
    process.env.SMTP_HOST = "";
    process.env.SMTP_PASS = "";
    try {
      const missingRes = await request(app)
        .post(`/api/admin/students/${roster1.id}/provision`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(missingRes.status).toBe(201);
      expect(missingRes.body.data.emailStatus).toBe("FAILED");
      expect(missingRes.body.data.failureReason).toContain("SMTP configuration is incomplete");
      expect(missingRes.body.data.failureReason).toContain("SMTP_HOST");
      expect(missingRes.body.data.failureReason).toContain("SMTP_PASS");
    } finally {
      process.env.SMTP_HOST = prevHost ?? "smtp.gmail.com";
      process.env.SMTP_PASS = prevPass ?? "test-app-password";
    }

    const code2 = `SMTP-AUTH-${Date.now()}`;
    const roster2 = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code2,
        studentCodeKey: code2.toLowerCase(),
        fullName: "Auth Fail Student",
        classGrade: "10",
        email: "auth.fail@example.test",
      },
    });

    sendMail.mockReset();
    const authErr = Object.assign(new Error("Invalid login: 535-5.7.8 Username and Password not accepted"), {
      code: "EAUTH",
      responseCode: 535,
    });
    sendMail.mockRejectedValueOnce(authErr);

    const authFailRes = await request(app)
      .post(`/api/admin/students/${roster2.id}/provision`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(authFailRes.status).toBe(201);
    expect(authFailRes.body.data.emailStatus).toBe("FAILED");
    expect(authFailRes.body.data.failureReason).toBe(
      "SMTP authentication failed. Verify SMTP_USER and Gmail App Password.",
    );

    const stored = await prisma.studentCredentialDelivery.findUnique({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster2.id, schoolId } },
      select: { status: true, failureReason: true },
    });
    expect(stored).toEqual({
      status: "FAILED",
      failureReason: "SMTP authentication failed. Verify SMTP_USER and Gmail App Password.",
    });
  });

  it("allows Teacher to add roster student, provision via Student ID without program/cohort gate, and resend after failure", async () => {
    const code = `TEACHER-ROSTER-${Date.now()}`;
    const addRes = await request(app)
      .post("/api/teacher/roster")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({
        studentCode: code,
        fullName: "Teacher Roster Student",
        classGrade: "10",
        section: "A",
        email: "teacher.roster.student@gmail.com",
      });
    expect(addRes.status).toBe(201);
    const id = addRes.body.data.id as string;

    // First attempt fails SMTP
    sendMail.mockReset();
    sendMail.mockRejectedValueOnce(new Error("transient network error"));
    const provisionRes = await request(app)
      .post("/api/teacher/students/provision")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ institutionStudentIds: [id] });
    expect(provisionRes.status).toBe(201);
    expect(provisionRes.body.data.createdCount).toBe(1);
    expect(provisionRes.body.data.emailFailedCount).toBe(1);

    // Resend succeeds and delivers Student ID + temporary password
    sendMail.mockResolvedValueOnce({ messageId: "teacher-resend-ok" });
    const resendRes = await request(app)
      .post(`/api/teacher/students/${id}/credential-email/resend`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(resendRes.status).toBe(200);
    expect(resendRes.body.data.status).toBe("SENT");

    const mail = sendMail.mock.calls[1]?.[0] as unknown as { to: string; text: string };
    expect(mail.to).toBe("teacher.roster.student@gmail.com");
    const tempPass = mail.text.match(/Temporary Password: ([^\n]+)/)?.[1];
    expect(tempPass).toBeTruthy();

    // Student logs in with Student ID and mustChangePassword is true
    const loginRes = await request(app).post("/api/auth/login").send({
      identifier: code,
      password: tempPass,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.mustChangePassword).toBe(true);
  });

  it("marks delivery FAILED instead of false-SENT when sendMail resolves with rejected recipient", async () => {
    const code = `REJECTED-RECIP-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code,
        studentCodeKey: code.toLowerCase(),
        fullName: "Rejected Recipient Student",
        classGrade: "10",
        email: "rejected.student@gmail.com",
      },
    });

    sendMail.mockReset();
    sendMail.mockResolvedValueOnce({
      messageId: "<rejected-msg@gmail.com>",
      accepted: [],
      rejected: ["rejected.student@gmail.com"],
      response: "550 5.1.1 User unknown",
      envelope: { from: "test@example.test", to: ["rejected.student@gmail.com"] },
    } as unknown as { messageId: string });

    const res = await request(app)
      .post("/api/teacher/students/provision")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ institutionStudentIds: [roster.id] });
    expect(res.status).toBe(201);
    expect(res.body.data.createdCount).toBe(1);
    expect(res.body.data.emailSentCount).toBe(0);
    expect(res.body.data.emailFailedCount).toBe(1);
    expect(res.body.data.results[0]).toEqual(
      expect.objectContaining({
        accountCreated: true,
        emailStatus: "FAILED",
        failureReason: "Recipient email address was rejected by the SMTP server.",
      }),
    );

    const stored = await prisma.studentCredentialDelivery.findUnique({
      where: { institutionStudentId_schoolId: { institutionStudentId: roster.id, schoolId } },
      select: { status: true, failureReason: true },
    });
    expect(stored).toEqual({
      status: "FAILED",
      failureReason: "Recipient email address was rejected by the SMTP server.",
    });
  });

  it("enforces HTTPS non-localhost FRONTEND_ORIGIN in production and never sends localhost URLs", async () => {
    const code1 = `PROD-NO-ORIGIN-${Date.now()}`;
    const r1 = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code1,
        studentCodeKey: code1.toLowerCase(),
        fullName: "Prod No Origin",
        classGrade: "10",
        email: "prod.noorigin@gmail.com",
      },
    });
    const code2 = `PROD-LOCALHOST-${Date.now()}`;
    const r2 = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code2,
        studentCodeKey: code2.toLowerCase(),
        fullName: "Prod Localhost",
        classGrade: "10",
        email: "prod.localhost@gmail.com",
      },
    });
    const code3 = `PROD-HTTPS-${Date.now()}`;
    const r3 = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code3,
        studentCodeKey: code3.toLowerCase(),
        fullName: "Prod HTTPS",
        classGrade: "10",
        email: "prod.https@gmail.com",
      },
    });

    const prevEnv = process.env.NODE_ENV;
    const prevOrigin = process.env.FRONTEND_ORIGIN;
    try {
      process.env.NODE_ENV = "production";
      sendMail.mockReset();

      // Missing FRONTEND_ORIGIN -> fails without calling sendMail
      process.env.FRONTEND_ORIGIN = "";
      const missingRes = await request(app)
        .post("/api/teacher/students/provision")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ institutionStudentIds: [r1.id] });
      expect(missingRes.status).toBe(201);
      expect(missingRes.body.data.results[0].emailStatus).toBe("FAILED");
      expect(missingRes.body.data.results[0].failureReason).toBe("FRONTEND_ORIGIN is required in production.");
      expect(sendMail).not.toHaveBeenCalled();

      // localhost FRONTEND_ORIGIN -> rejected without calling sendMail
      process.env.FRONTEND_ORIGIN = "https://localhost:5173";
      const localhostRes = await request(app)
        .post("/api/teacher/students/provision")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ institutionStudentIds: [r2.id] });
      expect(localhostRes.status).toBe(201);
      expect(localhostRes.body.data.results[0].emailStatus).toBe("FAILED");
      expect(localhostRes.body.data.results[0].failureReason).toBe(
        "FRONTEND_ORIGIN cannot point to localhost in production.",
      );
      expect(sendMail).not.toHaveBeenCalled();

      // Valid HTTPS production FRONTEND_ORIGIN -> sends production URL (no localhost)
      process.env.FRONTEND_ORIGIN = "https://biznovia.cv/";
      sendMail.mockResolvedValueOnce({
        messageId: "<prod-ok@gmail.com>",
        accepted: ["prod.https@gmail.com"],
        rejected: [],
        response: "250 2.0.0 OK",
        envelope: { from: "test@example.test", to: ["prod.https@gmail.com"] },
      } as unknown as { messageId: string });

      const prodRes = await request(app)
        .post("/api/teacher/students/provision")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ institutionStudentIds: [r3.id] });
      expect(prodRes.status).toBe(201);
      expect(prodRes.body.data.results[0].deliveryState).toBe("ACCEPTED");
      expect(sendMail).toHaveBeenCalledTimes(1);
      const sentText = (sendMail.mock.calls[0]?.[0] as unknown as { text: string }).text;
      expect(sentText).toContain("https://biznovia.cv/login");
      expect(sentText.toLowerCase()).not.toContain("localhost");
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevOrigin === undefined) delete process.env.FRONTEND_ORIGIN;
      else process.env.FRONTEND_ORIGIN = prevOrigin;
    }
  });

  it("reissues a replacement temporary credential and invalidates the previous one", async () => {
    const code = `REISSUE-${Date.now()}`;
    const roster = await prisma.institutionStudent.create({
      data: {
        schoolId,
        studentCode: code,
        studentCodeKey: code.toLowerCase(),
        fullName: "Reissue Student",
        classGrade: "10",
        email: "reissue.student@gmail.com",
      },
    });

    sendMail.mockReset();
    sendMail.mockResolvedValueOnce({ messageId: "<first@gmail.com>" });
    await request(app)
      .post("/api/teacher/students/provision")
      .set("Authorization", `Bearer ${teacherToken}`)
      .send({ institutionStudentIds: [roster.id] });

    const firstPass = (sendMail.mock.calls[0]?.[0] as unknown as { text: string }).text.match(
      /Temporary Password: ([^\n]+)/,
    )?.[1];
    expect(firstPass).toBeTruthy();

    sendMail.mockResolvedValueOnce({ messageId: "<reissued@gmail.com>" });
    const reissueRes = await request(app)
      .post(`/api/teacher/students/${roster.id}/credential-email/reissue`)
      .set("Authorization", `Bearer ${teacherToken}`);
    expect(reissueRes.status).toBe(200);
    expect(reissueRes.body.data.deliveryState).toBe("ACCEPTED");

    const secondPass = (sendMail.mock.calls[1]?.[0] as unknown as { text: string }).text.match(
      /Temporary Password: ([^\n]+)/,
    )?.[1];
    expect(secondPass).toBeTruthy();
    expect(secondPass).not.toBe(firstPass);

    // Old temporary password no longer works
    const oldLogin = await request(app).post("/api/auth/login").send({
      identifier: code,
      password: firstPass,
    });
    expect(oldLogin.status).toBe(401);

    // New temporary password works and enforces password change
    const newLogin = await request(app).post("/api/auth/login").send({
      identifier: code,
      password: secondPass,
    });
    expect(newLogin.status).toBe(200);
    expect(newLogin.body.data.user.mustChangePassword).toBe(true);
  });
});
