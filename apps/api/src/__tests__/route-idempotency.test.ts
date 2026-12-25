import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { findDemoAccount } from "../lib/demo-accounts.js";
import { createRosterLinkedStudent } from "./helpers.js";

import prisma from "../lib/prisma.js";

describe("financial route idempotency", () => {
  let teacherToken: string;
  let studentToken: string;
  let businessId: string;
  let productId: string;
  let cohortId: string;
  let teamId: string;
  let schoolId: string;

  beforeAll(async () => {
    const a = await request(app).post("/api/auth/login").set("Idempotency-Key", "setup-a-" + Math.random()).send({ email: findDemoAccount("ADMIN")!.email, password: findDemoAccount("ADMIN")!.password });
    const adminToken = a.body.data.token;
    schoolId = a.body.data.user.schoolId;

    const cRes = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "c-" + Math.random()).send({ name: "RouteIdem " + Date.now() });
    cohortId = cRes.body.data.id;
    const tRes = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "t-" + Math.random()).send({ name: "RouteTeam" });
    teamId = tRes.body.data.id;

    const student = await createRosterLinkedStudent(
      schoolId,
      "Route Student",
      "route_" + Date.now(),
      { teamId, password: "password123" },
    );
    studentToken = student.token;

    const bRes = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "b-" + Math.random()).send({ teamId, name: "Route Biz" });
    businessId = bRes.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "ap-" + Math.random()).send({});
    const pRes = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "p-" + Math.random()).send({ name: "Route Product", unit: "piece" });
    productId = pRes.body.data.id;
    await request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "si-" + Math.random()).send({ quantity: 50, unitCostPaise: 1000 });
  });

  afterAll(async () => {
    await prisma.saleItem.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.sale.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryMovement.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryBalance.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.expense.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.product.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.businessStatusEvent.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.business.deleteMany({ where: { id: businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId } }).catch(() => {});
  });

  it("sale creation replay and conflict", async () => {
    const key = "sale-route-" + Math.random();
    const payload = { items: [{ productId, quantity: 2, unitSellingPricePaise: 2000 }], note: "test" };
    const first = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    expect(first.status).toBe(201);
    const countBefore = await prisma.sale.count({ where: { businessId } });
    const second = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    const countAfter = await prisma.sale.count({ where: { businessId } });
    expect(countAfter).toBe(countBefore);
    const conflict = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ items: [{ productId, quantity: 5, unitSellingPricePaise: 2000 }] });
    expect(conflict.status).toBe(409);
  });

  it("expense creation replay and conflict", async () => {
    const key = "exp-route-" + Math.random();
    const payload = { title: "Route Exp", amountPaise: 500, category: "OTHER" };
    const first = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    expect(first.status).toBe(201);
    const countBefore = await prisma.expense.count({ where: { businessId } });
    const second = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    const countAfter = await prisma.expense.count({ where: { businessId } });
    expect(countAfter).toBe(countBefore);
    const conflict = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ title: "Different", amountPaise: 500, category: "OTHER" });
    expect(conflict.status).toBe(409);
  });

  it("sale reversal replay and conflict", async () => {
    const saleKey = "sale-rev-" + Math.random();
    const saleRes = await request(app).post(`/api/businesses/${businessId}/sales`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", saleKey).send({ items: [{ productId, quantity: 1, unitSellingPricePaise: 2000 }] });
    const saleId = saleRes.body.data.id;
    const revKey = "rev-" + Math.random();
    const first = await request(app).post(`/api/sales/${saleId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "test" });
    expect(first.status).toBe(200);
    const second = await request(app).post(`/api/sales/${saleId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "test" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    const conflict = await request(app).post(`/api/sales/${saleId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "different" });
    expect(conflict.status).toBe(409);
  });

  it("expense reversal replay and conflict", async () => {
    const expKey = "exp-rev-" + Math.random();
    const expRes = await request(app).post(`/api/businesses/${businessId}/expenses`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", expKey).send({ title: "Rev Exp", amountPaise: 300, category: "OTHER" });
    const expenseId = expRes.body.data.id;
    const revKey = "exprev-" + Math.random();
    const first = await request(app).post(`/api/expenses/${expenseId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "test" });
    expect(first.status).toBe(200);
    const second = await request(app).post(`/api/expenses/${expenseId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "test" });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    const conflict = await request(app).post(`/api/expenses/${expenseId}/reverse`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", revKey).send({ reversalNote: "different" });
    expect(conflict.status).toBe(409);
  });
});
