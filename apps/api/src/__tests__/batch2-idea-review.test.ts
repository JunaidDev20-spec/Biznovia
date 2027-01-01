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
    select: { id: true, email: true },
  });
  await prisma.institutionStudent.create({
    data: {
      schoolId,
      studentCode: username.toUpperCase(),
      studentCodeKey: username.toLowerCase(),
      fullName: `Student ${label}`,
      classGrade: "11",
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

describe("Batch 2: Teacher idea review, history, and business-plan integration", () => {
  let schoolAId = "";
  let schoolBId = "";
  let adminAToken = "";
  let assignedTeacherId = "";
  let assignedTeacherToken = "";
  let unassignedTeacherToken = "";
  let otherSchoolTeacherToken = "";
  let otherSchoolAdminToken = "";
  let student1Token = "";
  let student2Token = "";

  let programId = "";
  let idea1Id = "";
  let idea2Id = "";

  beforeAll(async () => {
    const schoolA = await createSecondSchool();
    schoolAId = schoolA.school.id;
    assignedTeacherId = schoolA.teacher.id;
    assignedTeacherToken = await login(schoolA.teacher.email, "teacherB123");

    const adminA = await createSchoolAdmin(schoolAId, "b2-admin-a");
    adminAToken = await login(adminA.email, adminA.password);

    const unassigned = await createTeacher(schoolAId, "b2-unassigned");
    unassignedTeacherToken = unassigned.token;

    const s1 = await createStudent(schoolAId, "b2-s1");
    student1Token = s1.token;
    const s2 = await createStudent(schoolAId, "b2-s2");
    student2Token = s2.token;

    const schoolB = await createSecondSchool();
    schoolBId = schoolB.school.id;
    otherSchoolTeacherToken = await login(schoolB.teacher.email, "teacherB123");
    const adminB = await createSchoolAdmin(schoolBId, "b2-admin-b");
    otherSchoolAdminToken = await login(adminB.email, adminB.password);

    const year = await prisma.academicYear.create({
      data: {
        schoolId: schoolAId,
        name: `B2 Year ${Date.now()}`,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });

    const createProg = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({
        academicYearId: year.id,
        name: "CleanTech Venture Program",
        description: "Sustainability ventures",
        objectives: "Prototype green solutions",
        eligibility: "Grades 9-12",
        startDate: "2026-02-01T00:00:00.000Z",
        endDate: "2026-11-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    expect(createProg.status).toBe(201);
    programId = createProg.body.data.id;

    await request(app)
      .post(`/api/admin/programs/${programId}/status`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });

    await request(app)
      .post(`/api/admin/programs/${programId}/assignments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teacherId: assignedTeacherId });

    // Both students select the program and submit an idea
    await request(app)
      .post(`/api/students/programs/${programId}/select`)
      .set("Authorization", `Bearer ${student1Token}`);
    await request(app)
      .post(`/api/students/programs/${programId}/select`)
      .set("Authorization", `Bearer ${student2Token}`);

    const i1 = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        programId,
        title: "Solar Micro-Irrigation",
        problemStatement: "Manual irrigation wastes water.",
        proposedSolution: "Solar moisture-triggered valves.",
        innovationDescription: "Low-power soil telemetry.",
        expectedImpact: "30% water savings.",
      });
    idea1Id = i1.body.data.id;
    await request(app)
      .post(`/api/students/ideas/${idea1Id}/submit`)
      .set("Authorization", `Bearer ${student1Token}`);

    const i2 = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${student2Token}`)
      .send({
        programId,
        title: "Campus Composting App",
        problemStatement: "Cafeteria food waste.",
        proposedSolution: "Pickup scheduling app.",
        innovationDescription: "Route optimization.",
        expectedImpact: "50% landfill reduction.",
      });
    idea2Id = i2.body.data.id;
    await request(app)
      .post(`/api/students/ideas/${idea2Id}/submit`)
      .set("Authorization", `Bearer ${student2Token}`);
  });

  afterAll(async () => {
    if (schoolAId) await cleanupSecondSchool(schoolAId);
    if (schoolBId) await cleanupSecondSchool(schoolBId);
  });

  it("enforces teacher assignment, admin scope, student denial, and cross-institution isolation", async () => {
    // Student cannot access review endpoints
    const studentList = await request(app)
      .get("/api/ideas")
      .set("Authorization", `Bearer ${student1Token}`);
    expect(studentList.status).toBe(403);

    const studentReview = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ decision: "APPROVE" });
    expect(studentReview.status).toBe(403);

    // Unassigned teacher in same school gets empty list & 403 on detail/review
    const unassignedList = await request(app)
      .get("/api/ideas")
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(unassignedList.status).toBe(200);
    expect(unassignedList.body.data).toHaveLength(0);

    const unassignedByProgram = await request(app)
      .get(`/api/ideas?programId=${programId}`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(unassignedByProgram.status).toBe(403);

    const unassignedDetail = await request(app)
      .get(`/api/ideas/${idea1Id}`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(unassignedDetail.status).toBe(403);

    const unassignedReview = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`)
      .send({ decision: "APPROVE" });
    expect(unassignedReview.status).toBe(403);

    // Cross-institution teacher & admin cannot access School A's idea
    const crossTeacherDetail = await request(app)
      .get(`/api/ideas/${idea1Id}`)
      .set("Authorization", `Bearer ${otherSchoolTeacherToken}`);
    expect(crossTeacherDetail.status).toBe(404);

    const crossAdminReview = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${otherSchoolAdminToken}`)
      .send({ decision: "APPROVE" });
    expect(crossAdminReview.status).toBe(404);

    // Assigned teacher and Institution Admin can view ideas in School A
    const teacherList = await request(app)
      .get("/api/ideas")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(teacherList.status).toBe(200);
    expect(teacherList.body.data.length).toBeGreaterThanOrEqual(2);

    const adminList = await request(app)
      .get("/api/ideas")
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it("requires feedback for rejection/revision and preserves review history across revision and approval", async () => {
    // Reject & revision without feedback fail with 400
    const missingFeedbackReject = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "REJECT", feedback: "" });
    expect(missingFeedbackReject.status).toBe(400);

    const missingFeedbackRevision = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "REQUEST_REVISION" });
    expect(missingFeedbackRevision.status).toBe(400);

    // Move to UNDER_REVIEW
    const startReview = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "START_REVIEW" });
    expect(startReview.status).toBe(200);
    expect(startReview.body.data.status).toBe("UNDER_REVIEW");

    // Request revision with feedback
    const requestRev = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "REQUEST_REVISION", feedback: "Add estimated sensor cost and farmer pilot plan." });
    expect(requestRev.status).toBe(200);
    expect(requestRev.body.data.status).toBe("REVISION_REQUESTED");
    expect(requestRev.body.data.reviewHistory).toHaveLength(2);

    // Unapproved (REVISION_REQUESTED) idea cannot enter business-plan development
    const unapprovedPlan = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        programId,
        ideaSubmissionId: idea1Id,
        name: "Solar Micro-Irrigation",
        productOrService: "IoT Valve",
        targetCustomers: "Small farmers",
        problemNeed: "Water waste",
        valueProposition: "Automated irrigation",
        objectives: "Save water",
        teamResponsibilities: "Hardware & field ops",
      });
    expect(unapprovedPlan.status).toBe(409);

    // Student edits and resubmits; previous feedback and reviewHistory are preserved
    const editRes = await request(app)
      .patch(`/api/students/ideas/${idea1Id}`)
      .set("Authorization", `Bearer ${student1Token}`)
      .send({ supportingInfo: "Pilot with 5 local farms; BOM Rs 950." });
    expect(editRes.status).toBe(200);

    const resubmitRes = await request(app)
      .post(`/api/students/ideas/${idea1Id}/submit`)
      .set("Authorization", `Bearer ${student1Token}`);
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.data.status).toBe("SUBMITTED");
    expect(resubmitRes.body.data.feedback).toBe("Add estimated sensor cost and farmer pilot plan.");
    expect(resubmitRes.body.data.reviewHistory).toHaveLength(2);

    // Teacher approves the resubmitted idea
    const approveRes = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "APPROVE", feedback: "Great pilot plan. Approved for business plan stage." });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("APPROVED");
    expect(approveRes.body.data.reviewedById).toBe(assignedTeacherId);
    expect(approveRes.body.data.reviewedAt).toBeTruthy();
    expect(approveRes.body.data.reviewHistory).toHaveLength(3);

    // Duplicate/invalid review after approval is rejected (409)
    const duplicateReview = await request(app)
      .post(`/api/ideas/${idea1Id}/review`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ decision: "REJECT", feedback: "Too late" });
    expect(duplicateReview.status).toBe(409);
  });

  it("allows approved ideas to enter business-plan development without auto-approving the plan", async () => {
    const planRes = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${student1Token}`)
      .send({
        programId,
        ideaSubmissionId: idea1Id,
        name: "Solar Micro-Irrigation",
        productOrService: "Solar IoT Valve",
        targetCustomers: "Smallholder farmers",
        problemNeed: "Water waste in irrigation",
        valueProposition: "30% water reduction",
        objectives: "Deploy 5 pilot units",
        teamResponsibilities: "Engineering & sales",
      });
    expect(planRes.status).toBe(201);
    expect(planRes.body.data.ideaSubmissionId).toBe(idea1Id);
    expect(planRes.body.data.status).toBe("DRAFT");

    // Reject idea2 and verify rejected idea cannot enter business-plan development
    const rejectRes = await request(app)
      .post(`/api/ideas/${idea2Id}/review`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ decision: "REJECT", feedback: "Out of scope for hardware clean-tech track." });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe("REJECTED");

    const rejectedPlanRes = await request(app)
      .post("/api/business-plans")
      .set("Authorization", `Bearer ${student2Token}`)
      .send({
        programId,
        ideaSubmissionId: idea2Id,
        name: "Campus Composting App",
        productOrService: "App",
        targetCustomers: "Schools",
        problemNeed: "Food waste",
        valueProposition: "Scheduling",
        objectives: "Launch",
        teamResponsibilities: "Software",
      });
    expect(rejectedPlanRes.status).toBe(409);
  });
});
