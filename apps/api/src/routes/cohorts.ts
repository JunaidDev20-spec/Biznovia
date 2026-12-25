import { Router } from "express";
import { success, failure, paramId } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createCohortSchema, createTeamBodySchema } from "@biznovia/shared";
import * as cohortService from "../services/cohort.js";
import * as invitationService from "../services/invitation.js";

const router = Router();

router.use(requireAuth);

// POST /api/cohorts
router.post("/", requireRole("ADMIN"), async (req, res, next) => {
  try {
    const parsed = createCohortSchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const cohort = await cohortService.createCohort(
      req.user!.schoolId,
      parsed.data.name,
      parsed.data.startDate,
      parsed.data.endDate,
    );
    return success(res, cohort, 201);
  } catch (err) {
    next(err);
  }
});

// GET /api/cohorts
router.get("/", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const cohorts = await cohortService.getCohorts(
      req.user!.schoolId,
      req.user!.role === "TEACHER",
    );
    return success(res, cohorts);
  } catch (err) {
    next(err);
  }
});

// GET /api/cohorts/:id
router.get("/:id", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const cohort = await cohortService.getCohort(
      req.user!.schoolId,
      paramId(req),
      req.user!.role === "TEACHER",
    );
    return success(res, cohort);
  } catch (err) {
    next(err);
  }
});

// POST /api/cohorts/:id/teams
router.post("/:id/teams", requireRole("ADMIN"), async (req, res, next) => {
  try {
    const parsed = createTeamBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const team = await cohortService.createTeam(
      req.user!.schoolId,
      paramId(req),
      parsed.data.name,
    );
    return success(res, team, 201);
  } catch (err) {
    next(err);
  }
});

// GET /api/cohorts/:id/teams
router.get("/:id/teams", requireRole("ADMIN", "TEACHER"), async (req, res, next) => {
  try {
    const teams = await cohortService.getTeams(
      req.user!.schoolId,
      paramId(req),
      req.user!.role === "TEACHER",
    );
    return success(res, teams);
  } catch (err) {
    next(err);
  }
});

// POST /api/cohorts/:id/invitations
router.post("/:id/invitations", requireRole("ADMIN"), (_req, res) => {
  return failure(
    res,
    "Student invitations must be issued by an assigned teacher from the institution roster",
    409,
  );
});

// GET /api/cohorts/:id/invitations
router.get("/:id/invitations", requireRole("ADMIN"), async (req, res, next) => {
  try {
    const invitations = await invitationService.getInvitations(
      req.user!.schoolId,
      paramId(req),
    );
    return success(res, invitations);
  } catch (err) {
    next(err);
  }
});

export default router;
