import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import app from "../app.js";
import { findDemoAccount } from "../lib/demo-accounts.js";
import { createRosterLinkedStudent } from "./helpers.js";

import prisma from "../lib/prisma.js";

describe("stock-in concurrency", () => {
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
    const cRes = await request(app).post("/api/cohorts").set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "c-" + Math.random()).send({ name: "StockConc " + Date.now() });
    cohortId = cRes.body.data.id;
    const tRes = await request(app).post(`/api/cohorts/${cohortId}/teams`).set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "t-" + Math.random()).send({ name: "StockTeam" });
    teamId = tRes.body.data.id;
    const student = await createRosterLinkedStudent(
      schoolId,
      "Stock Student",
      "stockconc_" + Date.now(),
      { teamId, password: "password123" },
    );
    studentToken = student.token;
    const bRes = await request(app).post("/api/businesses").set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "b-" + Math.random()).send({ teamId, name: "Stock Biz" });
    businessId = bRes.body.data.id;
    await request(app).post(`/api/businesses/${businessId}/approve`).set("Authorization", `Bearer ${adminToken}`).set("Idempotency-Key", "ap-" + Math.random()).send({});
    const pRes = await request(app).post(`/api/businesses/${businessId}/products`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "p-" + Math.random()).send({ name: "Stock Product", unit: "piece" });
    productId = pRes.body.data.id;
  });

  beforeEach(async () => {
    await prisma.inventoryMovement.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryBalance.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId, operation: "STOCK_IN" } }).catch(() => {});
  });

  afterAll(async () => {
    await prisma.inventoryMovement.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.inventoryBalance.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.product.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.businessStatusEvent.deleteMany({ where: { businessId } }).catch(() => {});
    await prisma.business.deleteMany({ where: { id: businessId } }).catch(() => {});
    await prisma.idempotencyKey.deleteMany({ where: { schoolId } }).catch(() => {});
  });

  it("identical concurrent stock-ins produce one movement", async () => {
    const key = "conc-stock-" + Math.random();
    const payload = { quantity: 5, unitCostPaise: 100 };
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async () => {
      await barrier;
      return request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send(payload);
    });
    gate.release!();
    await Promise.all(tasks);
    const movements = await prisma.inventoryMovement.findMany({ where: { businessId, type: "STOCK_IN" } });
    expect(movements.length).toBe(1);
  });

  it("conflicting concurrent stock-ins produce at most one movement", async () => {
    const key = "conflict-stock-" + Math.random();
    const n = 10;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async (_, i) => {
      await barrier;
      return request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", key).send({ quantity: 1 + (i % 3), unitCostPaise: 100 });
    });
    gate.release!();
    await Promise.all(tasks);
    const movements = await prisma.inventoryMovement.findMany({ where: { businessId, type: "STOCK_IN" } });
    expect(movements.length).toBeLessThanOrEqual(1);
  });

  it("distinct-key concurrent stock-ins all apply", async () => {
    const n = 5;
    const gate = { release: null as (() => void) | null };
    const barrier = new Promise<void>((resolve) => { gate.release = resolve; });
    const tasks = Array.from({ length: n }, async (_, i) => {
      await barrier;
      return request(app).post(`/api/products/${productId}/stock-in`).set("Authorization", `Bearer ${studentToken}`).set("Idempotency-Key", "distinct-" + i + "-" + Math.random()).send({ quantity: 2, unitCostPaise: 100 });
    });
    gate.release!();
    const results = await Promise.all(tasks);
    const ok = results.filter((r) => r.status === 201);
    expect(ok.length).toBe(n);
    const balance = await prisma.inventoryBalance.findFirst({ where: { productId } });
    expect(balance?.quantityOnHand).toBe(n * 2);
  });
});
