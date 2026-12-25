import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createInstitutionStudentSchema,
  importInstitutionStudentsSchema,
  updateInstitutionStudentSchema,
} from "@biznovia/shared";
import * as rosterService from "../services/institution-student.js";

const router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/students/template", (_req, res) => {
  return success(res, { csv: rosterService.rosterCsvTemplate() });
});

router.get("/students", async (req, res, next) => {
  try {
    const activation = req.query.activation === "activated" || req.query.activation === "pending"
      ? req.query.activation
      : undefined;
    const status = req.query.status === "ACTIVE" || req.query.status === "INACTIVE"
      ? req.query.status
      : undefined;
    const result = await rosterService.listInstitutionStudents(req.user!.schoolId, {
      q: typeof req.query.q === "string" ? req.query.q.trim() : undefined,
      status,
      activation,
      classGrade: typeof req.query.classGrade === "string" ? req.query.classGrade.trim() : undefined,
      section: typeof req.query.section === "string" ? req.query.section.trim() : undefined,
    });
    return success(res, result);
  } catch (err) {
    next(err);
  }
});

router.post("/students/import", async (req, res, next) => {
  try {
    const parsed = importInstitutionStudentsSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const summary = await rosterService.importInstitutionStudents(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data.csv,
    );
    return success(res, summary, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/students", async (req, res, next) => {
  try {
    const parsed = createInstitutionStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const student = await rosterService.createInstitutionStudent(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, student, 201);
  } catch (err) {
    next(err);
  }
});

router.get("/students/:id", async (req, res, next) => {
  try {
    return success(res, await rosterService.getInstitutionStudent(req.user!.schoolId, paramId(req)));
  } catch (err) {
    next(err);
  }
});

router.patch("/students/:id", async (req, res, next) => {
  try {
    const parsed = updateInstitutionStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const student = await rosterService.updateInstitutionStudent(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data,
    );
    return success(res, student);
  } catch (err) {
    next(err);
  }
});

export default router;
