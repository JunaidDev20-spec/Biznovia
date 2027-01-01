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

async function createStudentUser(schoolId: string, label: string) {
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
      classGrade: "10",
      email: emailFor(username),
      status: "ACTIVE",
      userId: user.id,
    },
  });
  const token = await login(user.email, password);
  return { ...user, token };
}

async function createTeacherUser(schoolId: string, label: string) {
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

describe("Batch 1: Program management, student discovery, and idea submission", () => {
  let schoolAId = "";
  let schoolBId = "";
  let adminAToken = "";
  let adminBToken = "";
  let assignedTeacherId = "";
  let assignedTeacherToken = "";
  let unassignedTeacherToken = "";
  let studentA1Id = "";
  let studentA1Token = "";
  let studentA2Token = "";
  let studentBToken = "";

  let otherSchoolTeacherToken = "";
  let yearAId = "";
  let publishedProgramId = "";
  let draftProgramId = "";
  let ideaId = "";

  beforeAll(async () => {
    const schoolA = await createSecondSchool();
    schoolAId = schoolA.school.id;
    assignedTeacherId = schoolA.teacher.id;
    assignedTeacherToken = await login(schoolA.teacher.email, "teacherB123");

    const adminA = await createSchoolAdmin(schoolAId, "batch1-admin-a");
    adminAToken = await login(adminA.email, adminA.password);

    const unassignedTeacher = await createTeacherUser(schoolAId, "batch1-unassigned");
    unassignedTeacherToken = unassignedTeacher.token;

    const sA1 = await createStudentUser(schoolAId, "batch1-s1");
    studentA1Id = sA1.id;
    studentA1Token = sA1.token;

    const sA2 = await createStudentUser(schoolAId, "batch1-s2");
    studentA2Token = sA2.token;

    const schoolB = await createSecondSchool();
    schoolBId = schoolB.school.id;
    otherSchoolTeacherToken = await login(schoolB.teacher.email, "teacherB123");
    const adminB = await createSchoolAdmin(schoolBId, "batch1-admin-b");
    adminBToken = await login(adminB.email, adminB.password);

    const sB = await createStudentUser(schoolBId, "batch1-sb");
    studentBToken = sB.token;

    const year = await prisma.academicYear.create({
      data: {
        schoolId: schoolAId,
        name: `Batch1 Year ${Date.now()}`,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });
    yearAId = year.id;
  });

  afterAll(async () => {
    if (schoolAId) await cleanupSecondSchool(schoolAId);
    if (schoolBId) await cleanupSecondSchool(schoolBId);
  });

  it("allows admin to create programs with objectives and eligibility, publish, and unpublish", async () => {
    const createRes = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({
        academicYearId: yearAId,
        name: "Innovation & Startup",
        description: "Build real-world ventures from scratch.",
        objectives: "Develop problem-solving and prototype skills.",
        eligibility: "Grades 9-12 in good standing",
        startDate: "2026-02-01T00:00:00.000Z",
        endDate: "2026-11-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    expect(createRes.status).toBe(201);
    publishedProgramId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe("DRAFT");
    expect(createRes.body.data.objectives).toBe("Develop problem-solving and prototype skills.");
    expect(createRes.body.data.eligibility).toBe("Grades 9-12 in good standing");

    // Publish
    const publishRes = await request(app)
      .post(`/api/admin/programs/${publishedProgramId}/status`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.status).toBe("ACTIVE");

    // Unpublish and re-publish
    const unpublishRes = await request(app)
      .post(`/api/admin/programs/${publishedProgramId}/status`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "DRAFT" });
    expect(unpublishRes.status).toBe(200);
    expect(unpublishRes.body.data.status).toBe("DRAFT");

    const republishRes = await request(app)
      .post(`/api/admin/programs/${publishedProgramId}/status`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ status: "ACTIVE" });
    expect(republishRes.status).toBe(200);

    // Create a second program that stays DRAFT (unpublished)
    const draftRes = await request(app)
      .post("/api/admin/programs")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({
        academicYearId: yearAId,
        name: "Unpublished Stealth Program",
        description: "Not yet open to students.",
        startDate: "2026-03-01T00:00:00.000Z",
        endDate: "2026-10-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    expect(draftRes.status).toBe(201);
    draftProgramId = draftRes.body.data.id;
  });

  it("enforces teacher authorization scope for program management and allows teacher creation within institution", async () => {
    // Student cannot create a program
    const studentCreate = await request(app)
      .post("/api/programs")
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({
        academicYearId: yearAId,
        name: "Unauthorized Student Program",
        startDate: "2026-03-01T00:00:00.000Z",
        endDate: "2026-10-30T00:00:00.000Z",
      });
    expect(studentCreate.status).toBe(403);

    // Cross-institution teacher cannot create a program using School A's academicYearId
    const crossTeacherCreate = await request(app)
      .post("/api/programs")
      .set("Authorization", `Bearer ${otherSchoolTeacherToken}`)
      .send({
        academicYearId: yearAId,
        name: "Cross-School Teacher Program",
        startDate: "2026-03-01T00:00:00.000Z",
        endDate: "2026-10-30T00:00:00.000Z",
      });
    expect(crossTeacherCreate.status).toBe(404);

    // Authorized teacher creates a program within their institution and is auto-assigned
    const teacherCreate = await request(app)
      .post("/api/programs")
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({
        academicYearId: yearAId,
        name: "Teacher Hardware Lab",
        description: "Created by an authorized teacher",
        objectives: "Build IoT prototypes",
        eligibility: "Grades 10-12",
        startDate: "2026-03-01T00:00:00.000Z",
        endDate: "2026-10-30T00:00:00.000Z",
        requireGuardianConsent: false,
      });
    expect(teacherCreate.status).toBe(201);
    const teacherProgramId = teacherCreate.body.data.id as string;
    expect(teacherCreate.body.data.status).toBe("DRAFT");

    // Creating teacher can view and publish their newly created program
    const teacherList = await request(app)
      .get("/api/programs")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(teacherList.status).toBe(200);
    expect(teacherList.body.data.map((p: { id: string }) => p.id)).toContain(teacherProgramId);

    const teacherPublish = await request(app)
      .post(`/api/programs/${teacherProgramId}/status`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ status: "ACTIVE" });
    expect(teacherPublish.status).toBe(200);
    expect(teacherPublish.body.data.status).toBe("ACTIVE");

    // Unassigned teacher in the same school still cannot view, edit, or unpublish it
    const otherTeacherGet = await request(app)
      .get(`/api/programs/${teacherProgramId}`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(otherTeacherGet.status).toBe(403);

    const otherTeacherPatch = await request(app)
      .patch(`/api/programs/${teacherProgramId}`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`)
      .send({ description: "Tampered" });
    expect(otherTeacherPatch.status).toBe(403);

    // Move teacher-created program back to DRAFT so student visibility tests stay focused on publishedProgramId
    const teacherUnpublish = await request(app)
      .post(`/api/programs/${teacherProgramId}/status`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ status: "DRAFT" });
    expect(teacherUnpublish.status).toBe(200);

    // Unassigned teacher cannot edit or publish/unpublish admin-created publishedProgramId
    const unassignedPatch = await request(app)
      .patch(`/api/programs/${publishedProgramId}`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`)
      .send({ description: "Tampered" });
    expect(unassignedPatch.status).toBe(403);

    const unassignedStatus = await request(app)
      .post(`/api/programs/${publishedProgramId}/status`)
      .set("Authorization", `Bearer ${unassignedTeacherToken}`)
      .send({ status: "DRAFT" });
    expect(unassignedStatus.status).toBe(403);

    // Assign teacher to publishedProgramId
    const assignRes = await request(app)
      .post(`/api/admin/programs/${publishedProgramId}/assignments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teacherId: assignedTeacherId });
    expect(assignRes.status).toBe(201);

    // Assigned teacher can update their assigned program
    const assignedPatch = await request(app)
      .patch(`/api/programs/${publishedProgramId}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ eligibility: "Grades 9-12 (updated by assigned teacher)" });
    expect(assignedPatch.status).toBe(200);
    expect(assignedPatch.body.data.eligibility).toBe("Grades 9-12 (updated by assigned teacher)");

    // Assigned teacher still cannot touch unassigned draftProgramId
    const assignedOtherPatch = await request(app)
      .patch(`/api/programs/${draftProgramId}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .send({ description: "Out of scope" });
    expect(assignedOtherPatch.status).toBe(403);
  });

  it("shows only published institution programs to students and hides unpublished programs", async () => {
    const listRes = await request(app)
      .get("/api/students/programs")
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(listRes.status).toBe(200);
    const ids = listRes.body.data.map((p: { id: string }) => p.id);
    expect(ids).toContain(publishedProgramId);
    expect(ids).not.toContain(draftProgramId);

    const publishedDetail = await request(app)
      .get(`/api/students/programs/${publishedProgramId}`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(publishedDetail.status).toBe(200);
    expect(publishedDetail.body.data.objectives).toBe("Develop problem-solving and prototype skills.");

    const draftDetail = await request(app)
      .get(`/api/students/programs/${draftProgramId}`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(draftDetail.status).toBe(404);
  });

  it("allows independent student program selection and prevents duplicate participation", async () => {
    const selectDraft = await request(app)
      .post(`/api/students/programs/${draftProgramId}/select`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(selectDraft.status).toBe(404);

    const selectRes = await request(app)
      .post(`/api/students/programs/${publishedProgramId}/select`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(selectRes.status).toBe(201);
    expect(selectRes.body.data.status).toBe("ACTIVE");
    expect(selectRes.body.data.studentId).toBe(studentA1Id);

    // Duplicate selection rejected
    const duplicateRes = await request(app)
      .post(`/api/students/programs/${publishedProgramId}/select`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(duplicateRes.status).toBe(409);
  });

  it("enforces required fields, program selection, idea submission, and ownership", async () => {
    // Student A2 has NOT selected the program yet
    const unselectedSubmit = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${studentA2Token}`)
      .send({
        programId: publishedProgramId,
        title: "Unenrolled Idea",
        problemStatement: "Problem",
        proposedSolution: "Solution",
        innovationDescription: "Innovation",
        expectedImpact: "Impact",
      });
    expect(unselectedSubmit.status).toBe(403);

    // Required field validation
    const invalidRes = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({
        programId: publishedProgramId,
        title: "Missing Fields Idea",
        problemStatement: "",
        proposedSolution: "Solution",
        innovationDescription: "Innovation",
        expectedImpact: "Impact",
      });
    expect(invalidRes.status).toBe(400);

    // Create draft idea
    const createIdea = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({
        programId: publishedProgramId,
        title: "Smart Agricultural Monitoring Device",
        problemStatement: "Smallholder farmers lack real-time soil moisture data.",
        proposedSolution: "Low-cost solar IoT sensor node with SMS alerts.",
        innovationDescription: "Combines LoRa telemetry with locally sourced sensors.",
        expectedImpact: "Reduces water waste by 25% for local farms.",
        supportingInfo: "Prototype BOM under Rs 1200.",
      });
    expect(createIdea.status).toBe(201);
    expect(createIdea.body.data.status).toBe("DRAFT");
    ideaId = createIdea.body.data.id;

    // Duplicate title in same program rejected
    const duplicateTitle = await request(app)
      .post("/api/students/ideas")
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({
        programId: publishedProgramId,
        title: "smart agricultural monitoring device",
        problemStatement: "Another",
        proposedSolution: "Another",
        innovationDescription: "Another",
        expectedImpact: "Another",
      });
    expect(duplicateTitle.status).toBe(409);

    // Update draft
    const patchIdea = await request(app)
      .patch(`/api/students/ideas/${ideaId}`)
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({ expectedImpact: "Reduces water waste by 30% for local farms." });
    expect(patchIdea.status).toBe(200);
    expect(patchIdea.body.data.expectedImpact).toBe("Reduces water waste by 30% for local farms.");

    // Student A2 cannot view, edit, or submit Student A1's idea
    const otherView = await request(app)
      .get(`/api/students/ideas/${ideaId}`)
      .set("Authorization", `Bearer ${studentA2Token}`);
    expect(otherView.status).toBe(403);

    const otherPatch = await request(app)
      .patch(`/api/students/ideas/${ideaId}`)
      .set("Authorization", `Bearer ${studentA2Token}`)
      .send({ title: "Hijacked" });
    expect(otherPatch.status).toBe(403);

    const otherSubmit = await request(app)
      .post(`/api/students/ideas/${ideaId}/submit`)
      .set("Authorization", `Bearer ${studentA2Token}`);
    expect(otherSubmit.status).toBe(403);

    // Student A1 submits the idea
    const submitRes = await request(app)
      .post(`/api/students/ideas/${ideaId}/submit`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe("SUBMITTED");
    expect(submitRes.body.data.submittedAt).toBeTruthy();

    // Cannot re-submit or edit after submission
    const resubmitRes = await request(app)
      .post(`/api/students/ideas/${ideaId}/submit`)
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(resubmitRes.status).toBe(409);

    const editSubmitted = await request(app)
      .patch(`/api/students/ideas/${ideaId}`)
      .set("Authorization", `Bearer ${studentA1Token}`)
      .send({ title: "Edited after submit" });
    expect(editSubmitted.status).toBe(409);

    // Student tracks their submissions
    const myIdeasRes = await request(app)
      .get("/api/students/ideas")
      .set("Authorization", `Bearer ${studentA1Token}`);
    expect(myIdeasRes.status).toBe(200);
    expect(myIdeasRes.body.data).toHaveLength(1);
    expect(myIdeasRes.body.data[0].status).toBe("SUBMITTED");
  });

  it("rejects cross-institution access to programs and ideas", async () => {
    const crossList = await request(app)
      .get("/api/students/programs")
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(crossList.status).toBe(200);
    expect(crossList.body.data.map((p: { id: string }) => p.id)).not.toContain(publishedProgramId);

    const crossDetail = await request(app)
      .get(`/api/students/programs/${publishedProgramId}`)
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(crossDetail.status).toBe(404);

    const crossSelect = await request(app)
      .post(`/api/students/programs/${publishedProgramId}/select`)
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(crossSelect.status).toBe(404);

    const crossIdea = await request(app)
      .get(`/api/students/ideas/${ideaId}`)
      .set("Authorization", `Bearer ${studentBToken}`);
    expect(crossIdea.status).toBe(404);

    const crossAdminPatch = await request(app)
      .patch(`/api/admin/programs/${publishedProgramId}`)
      .set("Authorization", `Bearer ${adminBToken}`)
      .send({ name: "Cross Tenant Hijack" });
    expect(crossAdminPatch.status).toBe(404);
  });
});
