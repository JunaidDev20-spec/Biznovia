import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { authorizeStudentsSchema, suspendBusinessSchema } from "@biznovia/shared";
import * as businessService from "../services/business.js";
import * as auditService from "../services/audit.js";
import * as idempotencyService from "../services/idempotency.js";
import * as authorizationService from "../services/student-authorization.js";
import { acquireBusinessLock } from "../services/business-lock.js";

const router = Router();

router.use(requireAuth, requireRole("TEACHER", "ADMIN"));

// GET /api/teacher/businesses/pending
router.get("/businesses/pending", async (req, res, next) => {
  try {
    const businesses = await businessService.getPendingBusinesses(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
    );
    return success(res, businesses);
  } catch (err) {
    next(err);
  }
});

// GET /api/teacher/businesses/:id/audit-logs
router.get("/businesses/:id/audit-logs", async (req, res, next) => {
  try {
    const logs = await auditService.getBusinessAuditLogs(
      req.user!.schoolId,
      paramId(req),
      req.user!.role,
      req.user!.userId,
    );
    return success(res, logs);
  } catch (err) {
    next(err);
  }
});

// POST /api/teacher/businesses/:id/suspend
router.post("/businesses/:id/suspend", async (req, res, next) => {
  try {
    const parsed = suspendBusinessSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const key = idempotencyService.extractIdempotencyKey(req);
    const requestHash = idempotencyService.hashRequest({ businessId: paramId(req), ...parsed.data });
    const result = await idempotencyService.withIdempotency(
      req.user!.schoolId,
      req.user!.userId,
      idempotencyService.IDEMPOTENCY_OPERATIONS.BUSINESS_SUSPEND,
      key,
      requestHash,
      async (tx) => {
        await acquireBusinessLock(tx, paramId(req));
        const business = await businessService.suspendBusinessTx(
          tx,
          req.user!.schoolId,
          req.user!.role,
          paramId(req),
          req.user!.userId,
          parsed.data.reason,
        );
        return { status: 200, body: business };
      },
    );
    return res.status(result.status).json({ success: true, data: result.body });
  } catch (err) {
    next(err);
  }
});

router.get("/roster", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const activation = req.query.activation === "activated" || req.query.activation === "pending"
      ? req.query.activation
      : undefined;
    const students = await authorizationService.listTeacherRoster(req.user!.schoolId, {
      q: typeof req.query.q === "string" ? req.query.q.trim() : undefined,
      classGrade: typeof req.query.classGrade === "string" ? req.query.classGrade.trim() : undefined,
      activation,
    });
    return success(res, students);
  } catch (err) {
    next(err);
  }
});

router.get("/student-authorizations", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const status = req.query.status;
    const allowed = status === "PENDING" || status === "REDEEMED" || status === "EXPIRED" || status === "REVOKED"
      ? status
      : undefined;
    const invitations = await authorizationService.listStudentAuthorizations(
      req.user!.schoolId,
      req.user!.userId,
      allowed,
    );
    return success(res, invitations);
  } catch (err) {
    next(err);
  }
});

router.post("/student-authorizations", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const parsed = authorizeStudentsSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const result = await authorizationService.authorizeRosterStudents(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, result, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/student-authorizations/:id/revoke", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const invitation = await authorizationService.revokeStudentAuthorization(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, invitation);
  } catch (err) {
    next(err);
  }
});

router.post("/student-authorizations/:id/resend", requireRole("TEACHER"), async (req, res, next) => {
  try {
    const result = await authorizationService.resendStudentAuthorization(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, result, 201);
  } catch (err) {
    next(err);
  }
});

export default router;
