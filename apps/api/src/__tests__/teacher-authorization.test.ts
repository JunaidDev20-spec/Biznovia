import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import {
  createSecondSchool,
  cleanupSecondSchool,
  createSchoolAdmin,
  assignBusinessToProgram,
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

async function createUser(schoolId: string, role: "TEACHER" | "STUDENT", label: string) {
  const slug = label.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const username = `${slug}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const password = "testPassword123";
  const user = await prisma.user.create({
    data: {
      schoolId,
      name: `Auth Test ${label}`,
      username,
      email: emailFor(username),
      passwordHash: hashPassword(password),
      role,
    },
    select: { id: true, email: true, username: true, role: true },
  });
  const token = await login(user.email, password);
  return { ...user, token, password };
}

describe("strict program-level teacher authorization", () => {
  let schoolAId = "";
  let schoolBId = "";
  let adminAToken = "";
  let adminAId = "";
  let adminBToken = "";

  let unassignedTeacherId = "";
  let unassignedTeacherToken = "";
  let assignedTeacherId = "";
  let assignedTeacherToken = "";
  let otherSchoolTeacherToken = "";

  let yearAId = "";
  let program1Id = "";
  let program2Id = "";

  let cohortId = "";
  let team1Id = "";
  let team2Id = "";
  let teamPendingId = "";
  let teamSuspendedId = "";

  let student1Id = "";
  let student1Token = "";
  let student2Token = "";
  let studentOtherTeamToken = "";

  let biz1Id = "";
  let biz2Id = "";
  let bizPending1Id = "";
  let bizPending2Id = "";
  let bizSuspended2Id = "";
  let legacyActiveBizId = "";
  let legacyWithdrawnBizId = "";

  let product1Id = "";
  let product2Id = "";
  let sale1Id = "";
  let sale2Id = "";
  let expense1Id = "";
  let expense2Id = "";
  let reversalReq2Id = "";
  let reversalReq1Id = "";

  beforeAll(async () => {
    const schoolA = await createSecondSchool();
    schoolAId = schoolA.school.id;
    assignedTeacherId = schoolA.teacher.id;
    assignedTeacherToken = await login(schoolA.teacher.email, "teacherB123");

    const adminA = await createSchoolAdmin(schoolAId, "auth-admin-a");
    adminAId = adminA.id;
    adminAToken = await login(adminA.email, adminA.password);

    const unassigned = await createUser(schoolAId, "TEACHER", "unassigned");
    unassignedTeacherId = unassigned.id;
    unassignedTeacherToken = unassigned.token;

    const schoolB = await createSecondSchool();
    schoolBId = schoolB.school.id;
    otherSchoolTeacherToken = await login(schoolB.teacher.email, "teacherB123");
    const adminB = await createSchoolAdmin(schoolBId, "auth-admin-b");
    adminBToken = await login(adminB.email, adminB.password);

    // Academic year + 2 programs in School A
    const year = await prisma.academicYear.create({
      data: {
        schoolId: schoolAId,
        name: `Auth Year ${Date.now()}`,
        startDate: new Date("2026-01-01T00:00:00.000Z"),
        endDate: new Date("2026-12-31T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });
    yearAId = year.id;

    const p1 = await prisma.enterpriseProgram.create({
      data: {
        schoolId: schoolAId,
        academicYearId: yearAId,
        name: `Program One ${Date.now()}`,
        startDate: new Date("2026-02-01T00:00:00.000Z"),
        endDate: new Date("2026-11-30T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });
    program1Id = p1.id;

    const p2 = await prisma.enterpriseProgram.create({
      data: {
        schoolId: schoolAId,
        academicYearId: yearAId,
        name: `Program Two ${Date.now()}`,
        startDate: new Date("2026-02-01T00:00:00.000Z"),
        endDate: new Date("2026-11-30T23:59:59.000Z"),
        status: "ACTIVE",
      },
    });
    program2Id = p2.id;

    // Assign assignedTeacher ONLY to Program 1 (NOT Program 2).
    // unassignedTeacher has zero assignments.
    // adminA has zero assignments (and must retain school-wide access).
    await prisma.teacherProgramAssignment.create({
      data: {
        schoolId: schoolAId,
        programId: program1Id,
        teacherId: assignedTeacherId,
        assignedById: adminAId,
      },
    });

    // Cohort + Teams created by ADMIN (Decision A1)
    const cohortRes = await request(app)
      .post("/api/cohorts")
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ name: `Auth Cohort ${Date.now()}` });
    expect(cohortRes.status).toBe(201);
    cohortId = cohortRes.body.data.id;

    const createTeam = async (name: string) => {
      const r = await request(app)
        .post(`/api/cohorts/${cohortId}/teams`)
        .set("Authorization", `Bearer ${adminAToken}`)
        .send({ name });
      expect(r.status).toBe(201);
      return r.body.data.id as string;
    };

    team1Id = await createTeam("Team One");
    team2Id = await createTeam("Team Two");
    teamPendingId = await createTeam("Team Pending");
    teamSuspendedId = await createTeam("Team Suspended");

    const enrollStudent = async (teamId: string, label: string, enrollmentProgramId = program1Id) => {
      const username = `${label}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const roster = await request(app)
        .post("/api/admin/students")
        .set("Authorization", `Bearer ${adminAToken}`)
        .send({ studentCode: `AUTH-${username}`, fullName: `Student ${label}`, classGrade: "10", email: `${username.toLowerCase()}@example.test` });
      expect(roster.status).toBe(201);
      const inv = await request(app)
        .post("/api/teacher/student-authorizations")
        .set("Authorization", `Bearer ${assignedTeacherToken}`)
        .send({
          institutionStudentIds: [roster.body.data.id],
          programId: program1Id,
          cohortId,
          teamId,
          expiresInHours: 24,
        });
      expect(inv.status).toBe(201);
      const reg = await request(app)
        .post("/api/auth/activate-student")
        .send({
          invitationToken: inv.body.data.invitations[0].token,
          username,
          email: emailFor(username),
          password: "studentPassword123",
        });
      expect(reg.status).toBe(201);
      if (enrollmentProgramId !== program1Id) {
        await prisma.programEnrollment.updateMany({
          where: { schoolId: schoolAId, programId: program1Id, studentId: reg.body.data.user.id },
          data: { programId: enrollmentProgramId },
        });
      }
      return { id: reg.body.data.user.id as string, token: reg.body.data.token as string };
    };

    const s1 = await enrollStudent(team1Id, "auths1");
    student1Id = s1.id;
    student1Token = s1.token;
    const s2 = await enrollStudent(team2Id, "auths2", program2Id);
    student2Token = s2.token;
    const sPending = await enrollStudent(teamPendingId, "authsp");
    const sSusp = await enrollStudent(teamSuspendedId, "authss", program2Id);
    studentOtherTeamToken = s2.token;

    // Businesses attached to Program 1 and Program 2
    const createBiz = async (token: string, teamId: string, name: string, programId: string) => {
      const r = await request(app)
        .post("/api/businesses")
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key("biz"))
        .send({ teamId, name });
      expect(r.status).toBe(201);
      const id = r.body.data.id as string;
      await assignBusinessToProgram(schoolAId, id, yearAId, programId);
      return id;
    };

    biz1Id = await createBiz(student1Token, team1Id, "Program 1 Biz", program1Id);
    biz2Id = await createBiz(student2Token, team2Id, "Program 2 Biz", program2Id);
    bizPending1Id = await createBiz(sPending.token, teamPendingId, "Program 1 Pending Biz", program1Id);
    bizSuspended2Id = await createBiz(sSusp.token, teamSuspendedId, "Program 2 Suspended Biz", program2Id);

    // Pending business in Program 2 (for cross-program approve/reject tests)
    const teamPending2Id = await createTeam("Team Pending P2");
    const sPending2 = await enrollStudent(teamPending2Id, "authsp2", program2Id);
    bizPending2Id = await createBiz(sPending2.token, teamPending2Id, "Program 2 Pending Biz", program2Id);

    // Legacy businesses (enterpriseProgramId: null) tied to Program 1 via
    // ACTIVE vs WITHDRAWN ProgramEnrollment
    const teamLegacyActiveId = await createTeam("Team Legacy Active");
    const sLegacyActive = await enrollStudent(teamLegacyActiveId, "authlga");
    const legacyActiveRes = await request(app)
      .post("/api/businesses")
      .set("Authorization", `Bearer ${sLegacyActive.token}`)
      .set("Idempotency-Key", key("biz-lga"))
      .send({ teamId: teamLegacyActiveId, name: "Legacy Active Enrollment Biz" });
    expect(legacyActiveRes.status).toBe(201);
    legacyActiveBizId = legacyActiveRes.body.data.id;
    await prisma.programEnrollment.updateMany({
      where: { schoolId: schoolAId, programId: program1Id, studentId: sLegacyActive.id },
      data: {
        status: "ACTIVE",
      },
    });

    const teamLegacyWithdrawnId = await createTeam("Team Legacy Withdrawn");
    const sLegacyWithdrawn = await enrollStudent(teamLegacyWithdrawnId, "authlgw");
    const legacyWithdrawnRes = await request(app)
      .post("/api/businesses")
      .set("Authorization", `Bearer ${sLegacyWithdrawn.token}`)
      .set("Idempotency-Key", key("biz-lgw"))
      .send({ teamId: teamLegacyWithdrawnId, name: "Legacy Withdrawn Enrollment Biz" });
    expect(legacyWithdrawnRes.status).toBe(201);
    legacyWithdrawnBizId = legacyWithdrawnRes.body.data.id;
    await prisma.programEnrollment.updateMany({
      where: { schoolId: schoolAId, programId: program1Id, studentId: sLegacyWithdrawn.id },
      data: {
        status: "WITHDRAWN",
        withdrawnAt: new Date(),
        withdrawnById: adminAId,
      },
    });

    // Approve biz1, biz2, bizSuspended2 via ADMIN
    for (const id of [biz1Id, biz2Id, bizSuspended2Id]) {
      const approve = await request(app)
        .post(`/api/businesses/${id}/approve`)
        .set("Authorization", `Bearer ${adminAToken}`)
        .set("Idempotency-Key", key("approve"))
        .send({});
      expect(approve.status).toBe(200);
    }

    // Create products, stock-in, sales, expenses for biz1, biz2, and bizSuspended2
    const seedOps = async (token: string, businessId: string, label: string) => {
      const p = await request(app)
        .post(`/api/businesses/${businessId}/products`)
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key("prod"))
        .send({ name: `${label} Product`, unit: "piece" });
      expect(p.status).toBe(201);
      const productId = p.body.data.id as string;

      const si = await request(app)
        .post(`/api/products/${productId}/stock-in`)
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key("si"))
        .send({ quantity: 20, unitCostPaise: 500 });
      expect(si.status).toBe(201);

      const sale = await request(app)
        .post(`/api/businesses/${businessId}/sales`)
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key("sale"))
        .send({ items: [{ productId, quantity: 2, unitSellingPricePaise: 1000 }] });
      expect(sale.status).toBe(201);
      const saleId = sale.body.data.id as string;

      const exp = await request(app)
        .post(`/api/businesses/${businessId}/expenses`)
        .set("Authorization", `Bearer ${token}`)
        .set("Idempotency-Key", key("exp"))
        .send({ title: `${label} Expense`, category: "OTHER", amountPaise: 200 });
      expect(exp.status).toBe(201);
      const expenseId = exp.body.data.id as string;

      return { productId, saleId, expenseId };
    };

    const ops1 = await seedOps(student1Token, biz1Id, "P1");
    product1Id = ops1.productId;
    sale1Id = ops1.saleId;
    expense1Id = ops1.expenseId;

    const ops2 = await seedOps(student2Token, biz2Id, "P2");
    product2Id = ops2.productId;
    sale2Id = ops2.saleId;
    expense2Id = ops2.expenseId;

    const opsSusp2 = await seedOps(sSusp.token, bizSuspended2Id, "P2Susp");

    // Suspend bizSuspended2 so we can create a reversal request inside Program 2
    const suspend2 = await request(app)
      .post(`/api/teacher/businesses/${bizSuspended2Id}/suspend`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .set("Idempotency-Key", key("susp2"))
      .send({ reason: "Testing program-scoped reversal requests" });
    expect(suspend2.status).toBe(200);

    const revReq2 = await request(app)
      .post(`/api/sales/${opsSusp2.saleId}/reversal-requests`)
      .set("Authorization", `Bearer ${sSusp.token}`)
      .set("Idempotency-Key", key("revreq2"))
      .send({ reason: "Duplicate sale in Program 2" });
    expect(revReq2.status).toBe(201);
    reversalReq2Id = revReq2.body.data.id;

    // Also create a reversal request in Program 1 by suspending a separate P1 business
    const p1SuspTeam = await createTeam("Team P1 Susp");
    const sP1Susp = await enrollStudent(p1SuspTeam, "authp1s");
    const bizP1SuspId = await createBiz(sP1Susp.token, p1SuspTeam, "P1 Susp Biz", program1Id);
    expect(
      (
        await request(app)
          .post(`/api/businesses/${bizP1SuspId}/approve`)
          .set("Authorization", `Bearer ${adminAToken}`)
          .set("Idempotency-Key", key("app-p1s"))
          .send({})
      ).status,
    ).toBe(200);
    const opsP1Susp = await seedOps(sP1Susp.token, bizP1SuspId, "P1Susp");
    expect(
      (
        await request(app)
          .post(`/api/teacher/businesses/${bizP1SuspId}/suspend`)
          .set("Authorization", `Bearer ${adminAToken}`)
          .set("Idempotency-Key", key("susp1"))
          .send({ reason: "Testing P1 reversal request" })
      ).status,
    ).toBe(200);
    const revReq1 = await request(app)
      .post(`/api/sales/${opsP1Susp.saleId}/reversal-requests`)
      .set("Authorization", `Bearer ${sP1Susp.token}`)
      .set("Idempotency-Key", key("revreq1"))
      .send({ reason: "Duplicate sale in Program 1" });
    expect(revReq1.status).toBe(201);
    reversalReq1Id = revReq1.body.data.id;
  }, 60000);

  afterAll(async () => {
    if (schoolBId) await cleanupSecondSchool(schoolBId).catch(() => {});
    if (schoolAId) await cleanupSecondSchool(schoolAId).catch(() => {});
  });

  // Scenario 1 & 2
  it("1-2. unassigned teacher receives empty business, pending-business, and reversal-request lists", async () => {
    const businesses = await request(app)
      .get("/api/businesses")
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(businesses.status).toBe(200);
    expect(businesses.body.data).toEqual([]);

    const pending = await request(app)
      .get("/api/teacher/businesses/pending")
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(pending.status).toBe(200);
    expect(pending.body.data).toEqual([]);

    const reversals = await request(app)
      .get("/api/reversal-requests")
      .set("Authorization", `Bearer ${unassignedTeacherToken}`);
    expect(reversals.status).toBe(200);
    expect(reversals.body.data).toEqual([]);
  });

  // Scenario 3
  it("3. unassigned teacher cannot access individual businesses or child resources", async () => {
    const getEndpoints = [
      `/api/businesses/${biz1Id}`,
      `/api/businesses/${biz1Id}/summary`,
      `/api/businesses/${biz1Id}/transactions`,
      `/api/businesses/${biz1Id}/products`,
      `/api/businesses/${biz1Id}/sales`,
      `/api/businesses/${biz1Id}/expenses`,
      `/api/teacher/businesses/${biz1Id}/audit-logs`,
      `/api/products/${product1Id}`,
      `/api/products/${product1Id}/inventory`,
      `/api/products/${product1Id}/inventory/movements`,
      `/api/sales/${sale1Id}`,
      `/api/expenses/${expense1Id}`,
      `/api/reversal-requests/${reversalReq1Id}`,
    ];
    for (const url of getEndpoints) {
      const res = await request(app).get(url).set("Authorization", `Bearer ${unassignedTeacherToken}`);
      expect(res.status, `GET ${url}`).toBe(403);
    }

    const mutations = [
      `/api/businesses/${bizPending1Id}/approve`,
      `/api/businesses/${bizPending1Id}/reject`,
      `/api/teacher/businesses/${biz1Id}/suspend`,
      `/api/reversal-requests/${reversalReq1Id}/approve`,
      `/api/reversal-requests/${reversalReq1Id}/reject`,
    ];
    for (const url of mutations) {
      const res = await request(app)
        .post(url)
        .set("Authorization", `Bearer ${unassignedTeacherToken}`)
        .set("Idempotency-Key", key("unassigned-mut"))
        .send({ reason: "Should be denied", note: "Should be denied" });
      expect(res.status, `POST ${url}`).toBe(403);
    }
  });

  // Scenario 4
  it("4. assigned teacher can access resources belonging to their assigned program", async () => {
    const list = await request(app)
      .get("/api/businesses")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(list.status).toBe(200);
    const ids = list.body.data.map((b: { id: string }) => b.id);
    expect(ids).toContain(biz1Id);
    expect(ids).not.toContain(biz2Id);

    const pending = await request(app)
      .get("/api/teacher/businesses/pending")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(pending.status).toBe(200);
    expect(pending.body.data.map((b: { id: string }) => b.id)).toContain(bizPending1Id);

    const reversals = await request(app)
      .get("/api/reversal-requests")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(reversals.status).toBe(200);
    const revIds = reversals.body.data.map((r: { id: string }) => r.id);
    expect(revIds).toContain(reversalReq1Id);
    expect(revIds).not.toContain(reversalReq2Id);

    const allowedGets = [
      `/api/businesses/${biz1Id}`,
      `/api/businesses/${biz1Id}/summary`,
      `/api/businesses/${biz1Id}/transactions`,
      `/api/businesses/${biz1Id}/products`,
      `/api/businesses/${biz1Id}/sales`,
      `/api/businesses/${biz1Id}/expenses`,
      `/api/teacher/businesses/${biz1Id}/audit-logs`,
      `/api/products/${product1Id}`,
      `/api/products/${product1Id}/inventory`,
      `/api/products/${product1Id}/inventory/movements`,
      `/api/sales/${sale1Id}`,
      `/api/expenses/${expense1Id}`,
      `/api/reversal-requests/${reversalReq1Id}`,
    ];
    for (const url of allowedGets) {
      const res = await request(app).get(url).set("Authorization", `Bearer ${assignedTeacherToken}`);
      expect(res.status, `GET ${url}`).toBe(200);
    }
  });

  // Scenario 5
  it("5. assigned teacher cannot access another program's resources", async () => {
    const blockedGets = [
      `/api/businesses/${biz2Id}`,
      `/api/businesses/${biz2Id}/summary`,
      `/api/businesses/${biz2Id}/transactions`,
      `/api/businesses/${biz2Id}/products`,
      `/api/businesses/${biz2Id}/sales`,
      `/api/businesses/${biz2Id}/expenses`,
      `/api/teacher/businesses/${biz2Id}/audit-logs`,
      `/api/products/${product2Id}`,
      `/api/products/${product2Id}/inventory`,
      `/api/products/${product2Id}/inventory/movements`,
      `/api/sales/${sale2Id}`,
      `/api/expenses/${expense2Id}`,
      `/api/reversal-requests/${reversalReq2Id}`,
    ];
    for (const url of blockedGets) {
      const res = await request(app).get(url).set("Authorization", `Bearer ${assignedTeacherToken}`);
      expect(res.status, `GET ${url}`).toBe(403);
    }

    const blockedMutations = [
      `/api/teacher/businesses/${biz2Id}/suspend`,
      `/api/reversal-requests/${reversalReq2Id}/approve`,
      `/api/reversal-requests/${reversalReq2Id}/reject`,
    ];
    for (const url of blockedMutations) {
      const res = await request(app)
        .post(url)
        .set("Authorization", `Bearer ${assignedTeacherToken}`)
        .set("Idempotency-Key", key("cross-prog"))
        .send({ reason: "Cross program attempt" });
      expect(res.status, `POST ${url}`).toBe(403);
    }
  });

  // Scenario 6
  it("6. institution admin retains school-wide access without program assignments", async () => {
    const businesses = await request(app)
      .get("/api/businesses")
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(businesses.status).toBe(200);
    const ids = businesses.body.data.map((b: { id: string }) => b.id);
    expect(ids).toEqual(expect.arrayContaining([biz1Id, biz2Id, bizPending1Id, bizSuspended2Id]));

    const adminGets = [
      `/api/businesses/${biz1Id}`,
      `/api/businesses/${biz2Id}`,
      `/api/businesses/${biz2Id}/sales`,
      `/api/businesses/${biz2Id}/expenses`,
      `/api/businesses/${biz2Id}/summary`,
      `/api/teacher/businesses/${biz2Id}/audit-logs`,
      `/api/reversal-requests`,
      `/api/reversal-requests/${reversalReq2Id}`,
      `/api/cohorts`,
      `/api/cohorts/${cohortId}`,
      `/api/teams/${team1Id}`,
      `/api/teams/${team1Id}/members`,
    ];
    for (const url of adminGets) {
      const res = await request(app).get(url).set("Authorization", `Bearer ${adminAToken}`);
      expect(res.status, `ADMIN GET ${url}`).toBe(200);
    }
  });

  // Scenario 7
  it("7. cross-school access remains prohibited (404 before 403)", async () => {
    const crossSchoolGets = [
      `/api/businesses/${biz1Id}`,
      `/api/businesses/${biz1Id}/sales`,
      `/api/businesses/${biz1Id}/expenses`,
      `/api/products/${product1Id}`,
      `/api/sales/${sale1Id}`,
      `/api/expenses/${expense1Id}`,
      `/api/reversal-requests/${reversalReq1Id}`,
    ];
    for (const url of crossSchoolGets) {
      const tRes = await request(app).get(url).set("Authorization", `Bearer ${otherSchoolTeacherToken}`);
      expect(tRes.status, `Other school TEACHER GET ${url}`).toBe(404);
      const aRes = await request(app).get(url).set("Authorization", `Bearer ${adminBToken}`);
      expect(aRes.status, `Other school ADMIN GET ${url}`).toBe(404);
    }

    const crossSchoolMut = await request(app)
      .post(`/api/reversal-requests/${reversalReq1Id}/approve`)
      .set("Authorization", `Bearer ${otherSchoolTeacherToken}`)
      .set("Idempotency-Key", key("xs-rev-app"));
    expect(crossSchoolMut.status).toBe(404);
  });

  // Scenario 8
  it("8. student permissions remain unchanged", async () => {
    expect(
      (await request(app).get(`/api/businesses/${biz1Id}`).set("Authorization", `Bearer ${student1Token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/businesses/${biz1Id}/sales`).set("Authorization", `Bearer ${student1Token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/businesses/${biz1Id}/expenses`).set("Authorization", `Bearer ${student1Token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/teams/${team1Id}`).set("Authorization", `Bearer ${student1Token}`)).status,
    ).toBe(200);
    expect(
      (await request(app).get(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${student1Token}`)).status,
    ).toBe(200);

    // Other team's student remains denied
    expect(
      (await request(app).get(`/api/businesses/${biz1Id}`).set("Authorization", `Bearer ${studentOtherTeamToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/teams/${team1Id}`).set("Authorization", `Bearer ${studentOtherTeamToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${studentOtherTeamToken}`)).status,
    ).toBe(403);
    expect(student1Id).toBeTruthy();
  });

  // Scenario 9
  it("9. removing a teacher's assignment immediately removes access on subsequent requests", async () => {
    const before = await request(app)
      .get(`/api/businesses/${biz1Id}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(before.status).toBe(200);

    const remove = await request(app)
      .delete(`/api/admin/programs/${program1Id}/assignments/${assignedTeacherId}`)
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(remove.status).toBe(200);

    const afterBiz = await request(app)
      .get(`/api/businesses/${biz1Id}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(afterBiz.status).toBe(403);

    const afterList = await request(app)
      .get("/api/businesses")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(afterList.status).toBe(200);
    expect(afterList.body.data).toEqual([]);

    const afterSale = await request(app)
      .get(`/api/sales/${sale1Id}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(afterSale.status).toBe(403);

    const afterRevList = await request(app)
      .get("/api/reversal-requests")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(afterRevList.status).toBe(200);
    expect(afterRevList.body.data).toEqual([]);

    const afterPending = await request(app)
      .get("/api/teacher/businesses/pending")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(afterPending.status).toBe(200);
    expect(afterPending.body.data).toEqual([]);

    const afterSuspend = await request(app)
      .post(`/api/teacher/businesses/${biz1Id}/suspend`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .set("Idempotency-Key", key("revoked-suspend"))
      .send({ reason: "Post-revocation attempt" });
    expect(afterSuspend.status).toBe(403);

    const afterRevApprove = await request(app)
      .post(`/api/reversal-requests/${reversalReq1Id}/approve`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .set("Idempotency-Key", key("revoked-rev-app"));
    expect(afterRevApprove.status).toBe(403);

    // Re-assign so teardown remains clean if more tests are added later
    const reassign = await request(app)
      .post(`/api/admin/programs/${program1Id}/assignments`)
      .set("Authorization", `Bearer ${adminAToken}`)
      .send({ teacherId: assignedTeacherId });
    expect(reassign.status).toBe(201);
  });

  // Scenario 10
  it("10. teachers can read cohort context but cannot manage cohorts or memberships", async () => {
    const teacherCalls = [
      () => request(app).get("/api/cohorts").set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).post("/api/cohorts").set("Authorization", `Bearer ${assignedTeacherToken}`).send({ name: "Blocked" }),
      () => request(app).get(`/api/cohorts/${cohortId}`).set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).get(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${assignedTeacherToken}`).send({ name: "Blocked Team" }),
      () => request(app).get(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).post(`/api/cohorts/${cohortId}/invitations`).set("Authorization", `Bearer ${assignedTeacherToken}`).send({ teamId: team1Id }),
      () => request(app).get(`/api/teams/${team1Id}`).set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).get(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${assignedTeacherToken}`),
      () => request(app).post(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${assignedTeacherToken}`).send({ userId: student1Id }),
    ];
    const expectedStatuses = [200, 403, 200, 200, 403, 403, 403, 200, 403, 403];
    for (const [index, call] of teacherCalls.entries()) {
      const res = await call();
      expect(res.status).toBe(expectedStatuses[index]);
    }

    // ADMIN retains access
    expect((await request(app).get("/api/cohorts").set("Authorization", `Bearer ${adminAToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/teams/${team1Id}`).set("Authorization", `Bearer ${adminAToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${adminAToken}`)).status).toBe(200);

    // STUDENT retains own-team read access and is still denied team mutation
    expect((await request(app).get(`/api/teams/${team1Id}`).set("Authorization", `Bearer ${student1Token}`)).status).toBe(200);
    expect((await request(app).get(`/api/teams/${team1Id}/members`).set("Authorization", `Bearer ${student1Token}`)).status).toBe(200);
    expect(
      (
        await request(app)
          .post(`/api/teams/${team1Id}/members`)
          .set("Authorization", `Bearer ${student1Token}`)
          .send({ userId: student1Id })
      ).status,
    ).toBe(403);
  });

  // Additional hardening scenarios
  it("11. cross-program teacher cannot approve or reject pending business in another program", async () => {
    const approveRes = await request(app)
      .post(`/api/businesses/${bizPending2Id}/approve`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .set("Idempotency-Key", key("xprog-approve"))
      .send({ note: "Should be denied" });
    expect(approveRes.status).toBe(403);

    const rejectRes = await request(app)
      .post(`/api/businesses/${bizPending2Id}/reject`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .set("Idempotency-Key", key("xprog-reject"))
      .send({ note: "Should be denied" });
    expect(rejectRes.status).toBe(403);

    const unchanged = await prisma.business.findUniqueOrThrow({ where: { id: bizPending2Id } });
    expect(unchanged.status).toBe("PENDING");
  });

  it("12. enrollment-based legacy business access allows ACTIVE and denies WITHDRAWN enrollment", async () => {
    const assignedList = await request(app)
      .get("/api/businesses")
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(assignedList.status).toBe(200);
    const assignedIds = assignedList.body.data.map((b: { id: string }) => b.id);
    expect(assignedIds).toContain(legacyActiveBizId);
    expect(assignedIds).not.toContain(legacyWithdrawnBizId);

    const activeGet = await request(app)
      .get(`/api/businesses/${legacyActiveBizId}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(activeGet.status).toBe(200);

    const withdrawnGet = await request(app)
      .get(`/api/businesses/${legacyWithdrawnBizId}`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`);
    expect(withdrawnGet.status).toBe(403);

    // Unassigned teacher is denied on both regardless of enrollment status
    expect(
      (await request(app).get(`/api/businesses/${legacyActiveBizId}`).set("Authorization", `Bearer ${unassignedTeacherToken}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/businesses/${legacyWithdrawnBizId}`).set("Authorization", `Bearer ${unassignedTeacherToken}`)).status,
    ).toBe(403);
  });

  it("13. teacher mutation is denied after their program assignment is removed", async () => {
    const removed = await request(app)
      .delete(`/api/admin/programs/${program1Id}/assignments/${assignedTeacherId}`)
      .set("Authorization", `Bearer ${adminAToken}`);
    expect(removed.status).toBe(200);

    const approveRes = await request(app)
      .post(`/api/businesses/${bizPending1Id}/approve`)
      .set("Authorization", `Bearer ${assignedTeacherToken}`)
      .set("Idempotency-Key", key("removed-assignment-approve"))
      .send({ note: "Should be denied after assignment removal" });
    expect(approveRes.status).toBe(403);

    const unchanged = await prisma.business.findUniqueOrThrow({ where: { id: bizPending1Id } });
    expect(unchanged.status).toBe("PENDING");
  });
});
