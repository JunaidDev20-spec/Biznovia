import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import {
  addTeamMemberSchema,
  createCohortSchema,
  createEnterpriseProgramSchema,
  createProgramInvitationSchema,
  createTeamBodySchema,
  updateEnterpriseProgramSchema,
  updateEnterpriseProgramStatusSchema,
} from "@biznovia/shared";
import * as programService from "../services/program.js";
import * as academicYearService from "../services/academic-year.js";
import * as authorizationService from "../services/student-authorization.js";
import * as cohortService from "../services/cohort.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    return success(res, await programService.getPrograms(req.user!.schoolId, req.user!.role, req.user!.userId));
  } catch (err) {
    next(err);
  }
});

router.get("/academic-years", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    return success(res, await academicYearService.getAcademicYears(req.user!.schoolId));
  } catch (err) {
    next(err);
  }
});

router.get("/report", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    return success(
      res,
      await programService.getTeacherProgramReport(
        req.user!.schoolId,
        req.user!.role,
        req.user!.userId,
      ),
    );
  } catch (err) {
    next(err);
  }
});

router.post("/", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const parsed = createEnterpriseProgramSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.createProgram(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
      { assignCreatorAsTeacher: req.user!.role === "TEACHER" },
    );
    return success(res, program, 201);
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

router.patch("/:id", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (req.user!.role === "TEACHER") {
      await programService.assertTeacherAssignedToProgram(req.user!.schoolId, req.user!.userId, id);
    }
    const parsed = updateEnterpriseProgramSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.updateProgram(
      req.user!.schoolId,
      req.user!.userId,
      id,
      parsed.data,
    );
    return success(res, program);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/status", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (req.user!.role === "TEACHER") {
      await programService.assertTeacherAssignedToProgram(req.user!.schoolId, req.user!.userId, id);
    }
    const parsed = updateEnterpriseProgramStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const program = await programService.updateProgramStatus(
      req.user!.schoolId,
      req.user!.userId,
      id,
      parsed.data.status,
    );
    return success(res, program);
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

// ── Program-Scoped Cohorts & Teams (Batch 3) ─────────────────────────────────

router.get("/:id/cohorts", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const programId = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, programId);
    return success(res, await cohortService.listProgramCohorts(req.user!.schoolId, programId));
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cohorts", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const programId = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, programId);
    const parsed = createCohortSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const cohort = await cohortService.createProgramCohort(
      req.user!.schoolId,
      req.user!.userId,
      programId,
      parsed.data.name,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    return success(res, cohort, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cohorts/:cohortId/teams", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const programId = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, programId);
    const parsed = createTeamBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const team = await cohortService.createProgramTeam(
      req.user!.schoolId,
      req.user!.userId,
      programId,
      paramId(req, "cohortId"),
      parsed.data.name,
    );
    return success(res, team, 201);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/cohorts/:cohortId/teams/:teamId/members", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const programId = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, programId);
    const parsed = addTeamMemberSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const member = await cohortService.addProgramTeamMember(
      req.user!.schoolId,
      req.user!.userId,
      programId,
      paramId(req, "cohortId"),
      paramId(req, "teamId"),
      parsed.data.userId,
    );
    return success(res, member, 201);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id/cohorts/:cohortId/teams/:teamId/members/:userId", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const programId = paramId(req);
    await programService.assertProgramAccess(req.user!.schoolId, req.user!.role, req.user!.userId, programId);
    const result = await cohortService.removeProgramTeamMember(
      req.user!.schoolId,
      req.user!.userId,
      programId,
      paramId(req, "cohortId"),
      paramId(req, "teamId"),
      paramId(req, "userId"),
    );
    return success(res, result);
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
