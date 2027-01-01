import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import {
  createSchoolAdmin,
  cleanupSecondSchool,
  createRosterLinkedStudent,
  emailFor,
} from "./helpers.js";
import { hashPassword } from "../lib/password.js";

describe("Cohort and team read access", () => {
  type TestSchool = {
    school: { id: string };
    teacher: { email: string; password: string };
  };

  let schoolA: TestSchool | undefined;
  let schoolB: TestSchool | undefined;
  let adminA: Awaited<ReturnType<typeof createSchoolAdmin>>;
  let adminB: Awaited<ReturnType<typeof createSchoolAdmin>>;
  let cohortAId: string;
  let cohortBId: string;
  let teamAId: string;
  let otherTeamAId: string;
  let teamBId: string;
  let studentAId: string;
  let adminAToken: string;
  let adminBToken: string;
  let teacherAToken: string;
  let teacherBToken: string;
  let studentAToken: string;

  async function login(email: string, password: string): Promise<string> {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email, password });
    expect(response.status).toBe(200);
    return response.body.data.token as string;
  }

  async function createTestSchool(label: string): Promise<TestSchool> {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const school = await prisma.school.create({
      data: { name: `Cohort Access ${label}`, slug: `cohort-access-${label.toLowerCase()}-${suffix}` },
      select: { id: true },
    });
    const username = `cohort_teacher_${label.toLowerCase()}_${suffix.replace(/[^a-z0-9_]/g, "")}`;
    const teacher = await prisma.user.create({
      data: {
        schoolId: school.id,
        name: `Cohort Access Teacher ${label}`,
        username,
        email: emailFor(username),
        passwordHash: hashPassword("cohortTeacher123"),
        role: "TEACHER",
      },
      select: { email: true },
    });
    return { school, teacher: { ...teacher, password: "cohortTeacher123" } };
  }

  beforeAll(async () => {
    schoolA = await createTestSchool("A");
    schoolB = await createTestSchool("B");
    adminA = await createSchoolAdmin(schoolA.school.id, "cohort-access-a");
    adminB = await createSchoolAdmin(schoolB.school.id, "cohort-access-b");

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const cohortA = await prisma.cohort.create({
      data: { schoolId: schoolA.school.id, name: `Access Cohort A ${suffix}` },
      select: { id: true },
    });
    const cohortB = await prisma.cohort.create({
      data: { schoolId: schoolB.school.id, name: `Access Cohort B ${suffix}` },
      select: { id: true },
    });
    cohortAId = cohortA.id;
    cohortBId = cohortB.id;

    const teamA = await prisma.team.create({
      data: { schoolId: schoolA.school.id, cohortId: cohortAId, name: `Access Team A ${suffix}` },
      select: { id: true },
    });
    const otherTeamA = await prisma.team.create({
      data: { schoolId: schoolA.school.id, cohortId: cohortAId, name: `Other Team A ${suffix}` },
      select: { id: true },
    });
    const teamB = await prisma.team.create({
      data: { schoolId: schoolB.school.id, cohortId: cohortBId, name: `Access Team B ${suffix}` },
      select: { id: true },
    });
    teamAId = teamA.id;
    otherTeamAId = otherTeamA.id;
    teamBId = teamB.id;

    const student = await createRosterLinkedStudent(
      schoolA.school.id,
      "Cohort Access Student",
      `cohort_student_${suffix.replace(/[^a-z0-9_]/g, "")}`,
      { teamId: teamAId, password: "cohortStudent123" },
    );
    studentAId = student.user.id;

    [adminAToken, adminBToken, teacherAToken, teacherBToken] =
      await Promise.all([
        login(adminA.email, adminA.password),
        login(adminB.email, adminB.password),
        login(schoolA.teacher.email, schoolA.teacher.password),
        login(schoolB.teacher.email, schoolB.teacher.password),
      ]);
    studentAToken = student.token;
  });

  afterAll(async () => {
    if (schoolA) await cleanupSecondSchool(schoolA.school.id);
    if (schoolB) await cleanupSecondSchool(schoolB.school.id);
  });

  it("allows admins to read cohorts and teams within their own school", async () => {
    const cohorts = await request(app)
      .get("/api/cohorts")
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(cohorts.status).toBe(200);
    expect(cohorts.body.data.some((cohort: { id: string }) => cohort.id === cohortAId)).toBe(true);
    expect(cohorts.body.data.some((cohort: { id: string }) => cohort.id === cohortBId)).toBe(false);
    const adminCohort = cohorts.body.data.find((cohort: { id: string }) => cohort.id === cohortAId);
    expect(adminCohort).toHaveProperty("schoolId", schoolA!.school.id);
    expect(adminCohort).toHaveProperty("_count.teams");
    expect(adminCohort).toHaveProperty("_count.members");

    const cohort = await request(app)
      .get(`/api/cohorts/${cohortAId}`)
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(cohort.status).toBe(200);
    expect(cohort.body.data).toHaveProperty("schoolId", schoolA!.school.id);
    expect(cohort.body.data).toHaveProperty("_count.teams");
    expect(cohort.body.data).toHaveProperty("_count.members");

    const teams = await request(app)
      .get(`/api/cohorts/${cohortAId}/teams`)
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(teams.status).toBe(200);
    expect(teams.body.data.some((team: { id: string }) => team.id === teamAId)).toBe(true);
    const adminTeamFromCohort = teams.body.data.find((team: { id: string }) => team.id === teamAId);
    expect(adminTeamFromCohort).toHaveProperty("schoolId", schoolA!.school.id);
    expect(adminTeamFromCohort).toHaveProperty("_count.members");
    expect(adminTeamFromCohort).toHaveProperty("_count.businesses");

    const team = await request(app)
      .get(`/api/teams/${teamAId}`)
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(team.status).toBe(200);
    expect(team.body.data.id).toBe(teamAId);
    expect(team.body.data).toHaveProperty("schoolId", schoolA!.school.id);
    expect(team.body.data).toHaveProperty("cohort.name");
    expect(team.body.data).toHaveProperty("_count.members");
    expect(team.body.data).toHaveProperty("_count.businesses");
  });

  it("allows teachers to read school-wide cohort and team selector data", async () => {
    const cohorts = await request(app)
      .get("/api/cohorts")
      .query({ schoolId: schoolB!.school.id })
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(cohorts.status).toBe(200);
    expect(cohorts.body.data.some((cohort: { id: string }) => cohort.id === cohortAId)).toBe(true);
    expect(cohorts.body.data.some((cohort: { id: string }) => cohort.id === cohortBId)).toBe(false);
    const teacherCohortList = cohorts.body.data.find((cohort: { id: string }) => cohort.id === cohortAId);
    expect(Object.keys(teacherCohortList).sort()).toEqual(["_count", "createdAt", "id", "name"]);
    expect(teacherCohortList._count).toEqual({ teams: 2, members: 1 });

    const cohort = await request(app)
      .get(`/api/cohorts/${cohortAId}`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(cohort.status).toBe(200);
    expect(cohort.body.data.id).toBe(cohortAId);
    expect(Object.keys(cohort.body.data).sort()).toEqual(["id", "name"]);

    const teams = await request(app)
      .get(`/api/cohorts/${cohortAId}/teams`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(teams.status).toBe(200);
    expect(teams.body.data.some((team: { id: string }) => team.id === teamAId)).toBe(true);
    const teacherTeamList = teams.body.data.find((team: { id: string }) => team.id === teamAId);
    expect(Object.keys(teacherTeamList).sort()).toEqual(["id", "name"]);

    const team = await request(app)
      .get(`/api/teams/${teamAId}`)
      .query({ schoolId: schoolB!.school.id })
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(team.status).toBe(200);
    expect(team.body.data.id).toBe(teamAId);
    expect(Object.keys(team.body.data).sort()).toEqual(["cohort", "id", "name"]);
    expect(Object.keys(team.body.data.cohort).sort()).toEqual(["name"]);
  });

  it("returns zero team and member counts for empty teacher cohorts", async () => {
    const emptyCohort = await prisma.cohort.create({
      data: { schoolId: schoolA!.school.id, name: `Empty Cohort ${Date.now()}` },
      select: { id: true },
    });

    const response = await request(app)
      .get("/api/cohorts")
      .set("Authorization", `Bearer ${teacherAToken}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toContainEqual(expect.objectContaining({
      id: emptyCohort.id,
      _count: { teams: 0, members: 0 },
    }));
  });

  it("does not allow teachers to read another school's cohorts or teams by ID", async () => {
    const cohort = await request(app)
      .get(`/api/cohorts/${cohortBId}`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(cohort.status).toBe(404);

    const teams = await request(app)
      .get(`/api/cohorts/${cohortBId}/teams`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(teams.status).toBe(404);

    const team = await request(app)
      .get(`/api/teams/${teamBId}`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(team.status).toBe(404);
  });

  it("keeps cohort, invitation, roster, and team-member mutations unavailable to teachers", async () => {
    const createCohort = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ name: "Teacher Cannot Create" });
    expect(createCohort.status).toBe(403);

    const createTeam = await request(app)
      .post(`/api/cohorts/${cohortAId}/teams`)
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ name: "Teacher Cannot Create" });
    expect(createTeam.status).toBe(403);

    const createInvitation = await request(app)
      .post(`/api/cohorts/${cohortAId}/invitations`)
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({});
    expect(createInvitation.status).toBe(403);

    const addMember = await request(app)
      .post(`/api/teams/${teamAId}/members`)
      .set("Authorization", `Bearer ${teacherAToken}`)
      .send({ userId: studentAId });
    expect(addMember.status).toBe(403);

    const readRoster = await request(app)
      .get(`/api/teams/${teamAId}/members`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(readRoster.status).toBe(403);

    const readInvitations = await request(app)
      .get(`/api/cohorts/${cohortAId}/invitations`)
      .set("Authorization", `Bearer ${teacherAToken}`);
    expect(readInvitations.status).toBe(403);
  });

  it("preserves student access to their own team and denies other teams and cohort reads", async () => {
    const ownTeam = await request(app)
      .get(`/api/teams/${teamAId}`)
      .set("Authorization", `Bearer ${studentAToken}`);
    expect(ownTeam.status).toBe(200);

    const otherTeam = await request(app)
      .get(`/api/teams/${otherTeamAId}`)
      .set("Authorization", `Bearer ${studentAToken}`);
    expect(otherTeam.status).toBe(403);

    const ownMembers = await request(app)
      .get(`/api/teams/${teamAId}/members`)
      .set("Authorization", `Bearer ${studentAToken}`);
    expect(ownMembers.status).toBe(200);

    const otherMembers = await request(app)
      .get(`/api/teams/${otherTeamAId}/members`)
      .set("Authorization", `Bearer ${studentAToken}`);
    expect(otherMembers.status).toBe(403);

    const cohorts = await request(app)
      .get("/api/cohorts")
      .set("Authorization", `Bearer ${studentAToken}`);
    expect(cohorts.status).toBe(403);
  });

  it("allows teachers to read only teams from their own school", async () => {
    const own = await request(app)
      .get(`/api/teams/${teamBId}`)
      .set("Authorization", `Bearer ${teacherBToken}`);
    expect(own.status).toBe(200);
    expect(own.body.data.id).toBe(teamBId);
  });
});
