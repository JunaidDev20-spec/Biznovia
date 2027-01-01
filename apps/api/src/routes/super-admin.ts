import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createSchoolSchema,
  createInstitutionAdminSchema,
  updateInstitutionStatusSchema,
  updateInstitutionAdminStatusSchema,
} from "@biznovia/shared";
import * as superAdminService from "../services/super-admin.js";

const router = Router();
router.use(requireAuth, requireRole("SUPER_ADMIN"));

router.get("/dashboard", async (_req, res, next) => {
  try {
    return success(res, await superAdminService.getGlobalDashboard());
  } catch (err) {
    next(err);
  }
});

router.get("/institutions", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    return success(res, await superAdminService.listInstitutions(q));
  } catch (err) {
    next(err);
  }
});

router.post("/institutions", async (req, res, next) => {
  try {
    const parsed = createSchoolSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    return success(res, await superAdminService.createInstitution(req.user!.userId, parsed.data), 201);
  } catch (err) {
    next(err);
  }
});

router.get("/institutions/:id", async (req, res, next) => {
  try {
    return success(res, await superAdminService.getInstitution(paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.patch("/institutions/:id/status", async (req, res, next) => {
  try {
    const parsed = updateInstitutionStatusSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    return success(res, await superAdminService.updateInstitutionStatus(
      req.user!.userId,
      paramId(req),
      parsed.data.status,
    ));
  } catch (err) {
    next(err);
  }
});

router.get("/institutions/:id/admins", async (req, res, next) => {
  try {
    return success(res, await superAdminService.listInstitutionAdmins(paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.post("/institutions/:id/admins", async (req, res, next) => {
  try {
    const parsed = createInstitutionAdminSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    return success(res, await superAdminService.createInstitutionAdmin(
      req.user!.userId,
      paramId(req),
      parsed.data,
    ), 201);
  } catch (err) {
    next(err);
  }
});

router.patch("/institutions/:id/admins/:adminId/status", async (req, res, next) => {
  try {
    const parsed = updateInstitutionAdminStatusSchema.safeParse(req.body);
    if (!parsed.success) return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    return success(res, await superAdminService.updateInstitutionAdminStatus(
      req.user!.userId,
      paramId(req),
      paramId(req, "adminId"),
      parsed.data.status,
    ));
  } catch (err) {
    next(err);
  }
});

export default router;
