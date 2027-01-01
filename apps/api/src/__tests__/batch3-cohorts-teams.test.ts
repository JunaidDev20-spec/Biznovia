import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import {
  cleanupSecondSchool,
  createSchoolAdmin,
  createSecondSchool,
  emailFor,
} from "./helpers.js";

function key(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function login(email: string, password: string): Promise<string> {
  const res = await request(app)
    .post("/api/auth/login")
    .set("Idempotency-Key", key("login"))
    .send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

async function createStudent(schoolId: string, label: string) {
  const username = `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = "studentPassword123";
  const user = await prisma.user.create({
    data: {
      schoolId,
      name: `Student ${label}`,
      username,
      email: emailFor(username),
      passwordHash: hashPassword(password),
      role: "STUDENT",
    },
    select: { id: true, email: true, username: true },
  });
  await prisma.institutionStudent.create({
    data: {
      schoolId,
      studentCode: username.toUpperCase(),
      studentCodeKey: username.toLowerCase(),
      fullName: `Student ${label}`,
      classGrade: "12",
      email: emailFor(username),
      status: "ACTIVE",
      userId: user.id,
    },
  });
  const token = await login(user.email, password);
  return { ...user, token };
}

async function createTeacher(schoolId: string, label: string) {
  const username = `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = "teacherPassword123";
  const user = await prisma.user.create({
    data: {
      schoolId,
      name: `Teacher ${label}`,
      username,
      email: emailFor(username),
      passwordHash: hashPassword(password),
      role: "TEACHER",
    },
    select: { id: true, email: true },
  });
  const token = await login(user.email, password);
  return { ...user, token };
}

describe("Batch 3: Cohorts, Teams, Reporting, and Full Workflow Integration", () => {
  let schoolAId = "";
  let schoolBId = "";
  let adminAToken = "";
  let assignedTeacherId = "";
  let assignedTeacherToken = "";
  let unassignedTeacherToken = "";
  let otherSchoolTeacherToken = "";
  let student1Id = "";
  let student1Token = "";
  let studentSoloId = "";
  let studentSoloToken = "";

  let programId = "";
  let otherProgramId = "";
  let cohortId = "";
  let teamId = "";

  beforeAll(async () => {
    const schoolA = await createSecondSchool();
    schoolAId = schoolA.school.id;
    assignedTeacherId = schoolA.teacher.id;
    assignedTeacherToken = await login(schoolA.teacher.email, "teacherB123");

    const adminA = await createSchoolAdmin(schoolAId, "b3-admin-a");
    adminAToken = await login(adminA.email, adminA.password);

    const unassigned = await createTeacher(schoolAId, "b3-unassigned");
    unassignedTeacherToken = unassigned.token;

    const s1 = await createStudent(schoolAId, "b3-s1");
    student1Id = s1.id;
    student1Token = s1.token;

    const sSolo = await createStudent(schoolAId, "b3-solo");
    studentSoloId = sSolo.id;
    studentSoloToken = sSolo.token;

    const schoolB = await createSecondSchool();
    schoolBId = schoolB.school.id;
    otherSchoolTeacherToken = await login(schoolB.teacher.email, "teacherB123");

    const year = await prisma.academicYear.create({
      data: {
        schoolId: schoolAId,
        name: `B3 Year ${Date.now()}`,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });

    const p1 = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({
        academicYearId: year.id,
        name: "Robotics & Venture Track",
        description: "Build hardware ventures",
        objectives: "Prototype and launch",
        eligibility: "All grades",
        startDate: "2026-02-01T00:00:00.000Z",
        endDate: "2026-11-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    programId = p1.body.data.id;

    await request(app)
      .post(`/api/admin/programs/${programId}/status`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });

    await request(app)
      .post(`/api/admin/programs/${programId}/assignments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teacherId: assignedTeacherId });

    const p2 = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({
        academicYearId: year.id,
        name: "Unassigned Program",
        startDate: "2026-02-01T00:00:00.000Z",
        endDate: "2026-11-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    otherProgramId = p2.body.data.id;

    // Student 1 selects programId; studentSolo will select later
    await request(app)
      .post(`/api/students/programs/${programId}/select`)
      .set("Authorization", `Bearer ${student1Token}`);
  });

  afterAll(async () => {
    if (schoolAId) await cleanupSecondSchool(schoolAId);
    if (schoolBId) await cleanupSecondSchool(schoolBId);
  });

  it("allows assigned teachers to create program cohorts, teams, and manage enrolled members while blocking unauthorized/cross-school access", async () => {
    // Unassigned teacher cannot list or create cohorts for programId
    const unassignedList = await request(app)
      .get(`/api/programs/${programId}/cohorts`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(unassignedList.status).toBe(403);

    const unassignedCreate = await request(app)
      .post(`/api/programs/${programId}/cohorts`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`)
      .send({ name: "Unauthorized Cohort" });
    expect(unassignedCreate.status).toBe(403);

    // Cross-school teacher gets 404
    const crossList = await request(app)
      .get(`/api/programs/${programId}/cohorts`)
      .set("Authorization", `Bearer ${otherSchoolTeacherToken}`);
    expect(crossList.status).toBe(404);

    // Assigned teacher creates a cohort linked to programId
    const createCohort = await request(app)
      .post(`/api/programs/${programId}/cohorts`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ name: "Robotics Fall Cohort" });
    expect(createCohort.status).toBe(201);
    cohortId = createCohort.body.data.id;
    expect(createCohort.body.data.program.id).toBe(programId);

    // Assigned teacher creates a team in that cohort
    const createTeam = await request(app)
      .post(`/api/programs/${programId}/cohorts/${cohortId}/teams`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ name: "Team Mechatronics" });
    expect(createTeam.status).toBe(201);
    teamId = createTeam.body.data.id;

    // Non-enrolled student cannot be added to the program team
    const addUnenrolled = await request(app)
      .post(`/api/programs/${programId}/cohorts/${cohortId}/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ userId: studentSoloId });
    expect(addUnenrolled.status).toBe(403);

    // Enrolled student1 can be added
    const addMember = await request(app)
      .post(`/api/programs/${programId}/cohorts/${cohortId}/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ userId: student1Id });
    expect(addMember.status).toBe(201);

    // Student1 sees their cohort, team, members, and program
    const studentCohorts = await request(app)
      .get("/api/students/cohorts")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(studentCohorts.status).toBe(200);
    expect(studentCohorts.body.data).toHaveLength(1);
    expect(studentCohorts.body.data[0].team.name).toBe("Team Mechatronics");
    expect(studentCohorts.body.data[0].team.cohort.program.id).toBe(programId);
    expect(studentCohorts.body.data[0].team.members).toHaveLength(1);

    // Assigned teacher can remove the member
    const removeMember = await request(app)
      .delete(`/api/programs/${programId}/cohorts/${cohortId}/teams/${teamId}/members/${student1Id}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(removeMember.status).toBe(200);
  });

  it("allows a student without any cohort or team to complete Stage 1 -> Stage 2 -> Stage 3 end-to-end", async () => {
    // Verify studentSolo has no cohort/team
    const soloCohorts = await request(app)
      .get("/api/students/cohorts")
      .set("Authorization", `Bearer ${studentSoloToken}`);
    expect(soloCohorts.status).toBe(200);
    expect(soloCohorts.body.data).toHaveLength(0);

    // Stage 1: Select program independently
    const selectRes = await request(app)
      .post(`/api/students/programs/${programId}/select`)
      .set("Authorization", `Bearer ${studentSoloToken}`);
    expect(selectRes.status).toBe(201);

    // Stage 2: Create & submit idea without cohort or team
    const ideaCreate = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${studentSoloToken}`)
      .send({
        programId,
        title: "Autonomous Greenhouse Sensor",
        problemStatement: "Greenhouses overheat unpredictably.",
        proposedSolution: "Automated vent actuator with temp/humidity sensor.",
        innovationDescription: "Solar-powered microcontroller node.",
        expectedImpact: "Prevents 20% crop loss.",
      });
    expect(ideaCreate.status).toBe(201);
    const ideaId = ideaCreate.body.data.id as string;

    const ideaSubmit = await request(app)
      .post(`/api/students/ideas/${ideaId}/submit`)
      .set("Authorization", `Bearer ${studentSoloToken}`);
    expect(ideaSubmit.status).toBe(200);

    const ideaApprove = await request(app)
      .post(`/api/ideas/${ideaId}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "APPROVE", feedback: "Approved for business plan." });
    expect(ideaApprove.status).toBe(200);
    expect(ideaApprove.body.data.status).toBe("APPROVED");

    // Stage 3: Create & submit business plan without cohort or team, then teacher approves plan
    const planCreate = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${studentSoloToken}`)
      .send({
        programId,
        ideaSubmissionId: ideaId,
        name: "Greenhouse Sensor Co",
        productOrService: "Solar vent sensor",
        targetCustomers: "Local nurseries",
        problemNeed: "Overheating crop loss",
        valueProposition: "Low-cost automation",
        objectives: "Sell 10 pilot kits",
        teamResponsibilities: "Founder handles build and sales",
      });
    expect(planCreate.status).toBe(201);
    expect(planCreate.body.data.status).toBe("DRAFT");
    const planId = planCreate.body.data.id as string;

    const planSubmit = await request(app)
      .post(`/api/business-plans/${planId}/submit`)
      .set("Authorization", `Bearer ${studentSoloToken}`);
    expect(planSubmit.status).toBe(200);
    expect(planSubmit.body.data.status).toBe("SUBMITTED");

    const planApprove = await request(app)
      .post(`/api/business-plans/${planId}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "APPROVE", feedback: "Solid plan." });
    expect(planApprove.status).toBe(200);
    expect(planApprove.body.data.status).toBe("APPROVED");
  });

  it("scopes teacher program reporting to authorized programs while admin sees all institution programs", async () => {
    const teacherReport = await request(app)
      .get("/api/programs/report")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(teacherReport.status).toBe(200);
    const teacherProgramIds = teacherReport.body.data.map((r: { id: string }) => r.id);
    expect(teacherProgramIds).toContain(programId);
    expect(teacherProgramIds).not.toContain(otherProgramId);

    const row = teacherReport.body.data.find((r: { id: string }) => r.id === programId);
    expect(row.enrolledStudents).toBe(2);
    expect(row.ideas.approved).toBe(1);
    expect(row.businessPlans.approved).toBe(1);
    expect(row.cohorts).toBe(1);
    expect(row.teams).toBe(1);

    const adminReport = await request(app)
      .get("/api/programs/report")
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(adminReport.status).toBe(200);
    const adminProgramIds = adminReport.body.data.map((r: { id: string }) => r.id);
    expect(adminProgramIds).toContain(programId);
    expect(adminProgramIds).toContain(otherProgramId);
  });
});
