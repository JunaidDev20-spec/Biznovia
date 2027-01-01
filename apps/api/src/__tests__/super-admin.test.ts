import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import { signToken } from "../lib/jwt.js";
import { hashPassword } from "../lib/password.js";

describe("Super Admin institution workflows", () => {
  let platformSchoolId = "";
  let institutionId = "";
  let secondInstitutionId = "";
  let superAdminId = "";
  let superAdminToken = "";
  let adminToken = "";
  let adminId = "";
  let secondAdminToken = "";
  const suffix = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`;

  beforeAll(async () => {
    const platform = await prisma.school.create({
      data: { name: `Platform ${suffix}`, slug: `platform-${suffix}`, status: "ACTIVE" },
    });
    platformSchoolId = platform.id;
    const superAdmin = await prisma.user.create({
      data: {
        schoolId: platform.id,
        name: "Super Admin Test",
        username: `super_admin_${suffix}`,
        email: `super_${suffix}@test.example`,
        passwordHash: hashPassword("SuperAdmin123"),
        role: "SUPER_ADMIN",
      },
    });
    superAdminId = superAdmin.id;
    superAdminToken = signToken({
      userId: superAdmin.id,
      schoolId: platform.id,
      role: "SUPER_ADMIN",
      username: superAdmin.username,
    });

    const institution = await prisma.school.create({
      data: { name: `Institution A ${suffix}`, slug: `institution-a-${suffix}`, status: "ACTIVE" },
    });
    institutionId = institution.id;
    const secondInstitution = await prisma.school.create({
      data: { name: `Institution B ${suffix}`, slug: `institution-b-${suffix}`, status: "ACTIVE" },
    });
    secondInstitutionId = secondInstitution.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { schoolId: { in: [platformSchoolId, institutionId, secondInstitutionId] } } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { schoolId: { in: [platformSchoolId, institutionId, secondInstitutionId] } } }).catch(() => undefined);
    await prisma.school.deleteMany({ where: { id: { in: [platformSchoolId, institutionId, secondInstitutionId] } } }).catch(() => undefined);
  });

  it("denies Super Admin routes to institution roles", async () => {
    const admin = await prisma.user.create({
      data: {
        schoolId: institutionId,
        name: "Institution Admin",
        username: `admin_${suffix}`,
        email: `admin_${suffix}@test.example`,
        passwordHash: hashPassword("Institution123"),
        role: "ADMIN",
      },
    });
    adminId = admin.id;
    adminToken = signToken({
      userId: admin.id,
      schoolId: institutionId,
      role: "ADMIN",
      username: admin.username,
    });

    const response = await request(app)
      .get("/api/super-admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(response.status).toBe(403);
  });

  it("creates institutions and institution admins through Super Admin routes", async () => {
    const created = await request(app)
      .post("/api/super-admin/institutions")
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({ name: `Created Institution ${suffix}`, slug: `created-${suffix}` });
    expect(created.status).toBe(201);

    const createdAdmin = await request(app)
      .post(`/api/super-admin/institutions/${created.body.data.id}/admins`)
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({
        name: "Created Institution Admin",
        username: `created_admin_${suffix}`,
        email: `created_admin_${suffix}@test.example`,
        password: "Institution123",
      });
    expect(createdAdmin.status).toBe(201);
    expect(createdAdmin.body.data.role).toBe("ADMIN");
    expect(createdAdmin.body.data.schoolId).toBe(created.body.data.id);

    const login = await request(app).post("/api/auth/login").send({
      email: createdAdmin.body.data.email,
      password: "Institution123",
    });
    expect(login.status).toBe(200);

    await prisma.user.deleteMany({ where: { schoolId: created.body.data.id } });
    await prisma.auditLog.deleteMany({ where: { schoolId: created.body.data.id } });
    await prisma.school.delete({ where: { id: created.body.data.id } });
  });

  it("suspends and reactivates an institution and blocks existing sessions", async () => {
    const suspended = await request(app)
      .patch(`/api/super-admin/institutions/${institutionId}/status`)
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({ status: "SUSPENDED" });
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.status).toBe("SUSPENDED");

    const login = await request(app).post("/api/auth/login").send({
      email: `admin_${suffix}@test.example`,
      password: "Institution123",
    });
    expect(login.status).toBe(403);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(me.status).toBe(403);

    const reactivated = await request(app)
      .patch(`/api/super-admin/institutions/${institutionId}/status`)
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({ status: "ACTIVE" });
    expect(reactivated.status).toBe(200);

    const loginAgain = await request(app).post("/api/auth/login").send({
      email: `admin_${suffix}@test.example`,
      password: "Institution123",
    });
    expect(loginAgain.status).toBe(200);
  });

  it("suspends Institution Admin accounts without allowing cross-institution access", async () => {
    const suspended = await request(app)
      .patch(`/api/super-admin/institutions/${institutionId}/admins/${adminId}/status`)
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({ status: "SUSPENDED" });
    expect(suspended.status).toBe(200);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(me.status).toBe(401);

    const crossInstitution = await request(app)
      .get(`/api/super-admin/institutions/${secondInstitutionId}`)
      .set("Authorization", `Bearer ${superAdminToken}`);
    expect(crossInstitution.status).toBe(200);
    expect(crossInstitution.body.data.id).toBe(secondInstitutionId);

    const reactivate = await request(app)
      .patch(`/api/super-admin/institutions/${institutionId}/admins/${adminId}/status`)
      .set("Authorization", `Bearer ${superAdminToken}`)
      .send({ status: "ACTIVE" });
    expect(reactivate.status).toBe(200);
  });

  it("does not expose cross-institution institutions to an Institution Admin", async () => {
    const secondAdmin = await prisma.user.create({
      data: {
        schoolId: secondInstitutionId,
        name: "Second Institution Admin",
        username: `second_admin_${suffix}`,
        email: `second_admin_${suffix}@test.example`,
        passwordHash: hashPassword("Institution123"),
        role: "ADMIN",
      },
    });
    secondAdminToken = signToken({
      userId: secondAdmin.id,
      schoolId: secondInstitutionId,
      role: "ADMIN",
      username: secondAdmin.username,
    });

    const dashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${secondAdminToken}`);
    expect(dashboard.status).toBe(200);

    const institutions = await request(app)
      .get("/api/super-admin/institutions")
      .set("Authorization", `Bearer ${secondAdminToken}`);
    expect(institutions.status).toBe(403);
  });
});
