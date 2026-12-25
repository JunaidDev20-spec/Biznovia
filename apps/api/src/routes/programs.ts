import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createProgramInvitationSchema } from "@biznovia/shared";
import * as programService from "../services/program.js";
import * as authorizationService from "../services/student-authorization.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    return success(res, await programService.getPrograms(req.user!.schoolId, req.user!.role, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    return success(res, await programService.getProgram(req.user!.schoolId, paramId(req), req.user!.role, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/:id/enrollments", async (req, res, next) => {
  try {
    const id = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, id);
    return success(res, await programService.listEnrollments(req.user!.schoolId, id));
  } catch (err) {
    next(err);
  }
});

router.post(
  "/:id/invitations",
  requireRole("TEACHER"),
  async (req, res, next) => {
    try {
      const parsed = createProgramInvitationSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
      }

      const result = await authorizationService.authorizeRosterStudents(
        req.user!.schoolId,
        req.user!.userId,
        {
          institutionStudentIds: [parsed.data.institutionStudentId],
          programId: paramId(req),
          cohortId: parsed.data.cohortId,
          teamId: parsed.data.teamId,
          expiresInHours: parsed.data.expiresInHours,
        },
      );
      const issued = result.invitations[0];
      if (!issued) {
        throw new Error("Roster authorization did not return an invitation");
      }

      return success(
        res,
        {
          invitation: {
            ...issued.invitation,
            programId: paramId(req),
            cohortId: parsed.data.cohortId,
            teamId: parsed.data.teamId ?? null,
            redeemedAt: null,
          },
          token: issued.token,
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

export default router;
