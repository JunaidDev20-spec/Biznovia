import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  createInstitutionStudentSchema,
  importInstitutionStudentsSchema,
  updateInstitutionStudentSchema,
} from "@biznovia/shared";
import * as rosterService from "../services/institution-student.js";
import * as provisioningService from "../services/student-provisioning.js";

const router = Router();

router.use(requireAuth, requireRole("ADMIN"));

router.get("/students/template", (_req, res) => {
  return success(res, { csv: rosterService.rosterCsvTemplate() });
});

router.get("/students", async (req, res, next) => {
  try {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 100);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
      return failure(res, "Page must be a positive integer and page size must be between 1 and 100", 400);
    }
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
      page,
      pageSize,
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
    const provisioning = [];
    for (const created of summary.created) {
      try {
        provisioning.push({
          rowNumber: created.rowNumber,
          ...(await provisioningService.provisionInstitutionStudent(
          req.user!.schoolId,
          req.user!.userId,
          created.id,
          )),
        });
      } catch (err) {
        provisioning.push({
          accountCreated: false,
          emailStatus: "NOT_ATTEMPTED" as const,
          rowNumber: created.rowNumber,
          studentId: created.studentCode,
          account: null,
          message: err instanceof Error ? err.message : "Could not provision student",
        });
      }
    }
    return success(res, {
      ...summary,
      accountCreatedCount: provisioning.filter((item) => item.accountCreated).length,
      emailSentCount: provisioning.filter((item) => item.emailStatus === "SENT").length,
      emailFailedCount: provisioning.filter((item) => item.emailStatus === "FAILED").length,
      provisioningFailedCount: provisioning.filter((item) => !item.accountCreated).length,
      provisioning,
    }, 201);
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

router.post("/students/:id/provision", async (req, res, next) => {
  try {
    const result = await provisioningService.provisionInstitutionStudent(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, result, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/students/:id/credential-email/resend", async (req, res, next) => {
  try {
    const result = await provisioningService.resendStudentCredentialEmail(
      req.user!.schoolId,
      paramId(req),
    );
    return success(res, result);
  } catch (err) {
    next(err);
  }
});

router.post("/students/:id/credential-email/reissue", async (req, res, next) => {
  try {
    const result = await provisioningService.reissueStudentCredential(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, result);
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
