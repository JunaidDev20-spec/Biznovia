import { Router } from "express";
import { failure, paramId, success } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { reviewIdeaSubmissionSchema } from "@biznovia/shared";
import * as ideaSubmissionService from "../services/idea-submission.js";

const router = Router();

router.use(requireAuth, requireRole("TEACHER", "ADMIN"));

router.get("/", async (req, res, next) => {
  try {
    const programId = typeof req.query.programId === "string" && req.query.programId ? req.query.programId : undefined;
    const status = typeof req.query.status === "string" && req.query.status ? req.query.status : undefined;
    const q = typeof req.query.q === "string" && req.query.q ? req.query.q : undefined;
    const ideas = await ideaSubmissionService.listIdeasForReview(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
      { programId, status, q },
    );
    return success(res, ideas);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const idea = await ideaSubmissionService.getIdeaForReview(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
      paramId(req),
    );
    return success(res, idea);
  } catch (err) {
    next(err);
  }
});

router.post("/:id/review", async (req, res, next) => {
  try {
    const parsed = reviewIdeaSubmissionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const idea = await ideaSubmissionService.reviewIdeaSubmission(
      req.user!.schoolId,
      req.user!.role,
      req.user!.userId,
      paramId(req),
      parsed.data.decision,
      parsed.data.feedback,
    );
    return success(res, idea);
  } catch (err) {
    next(err);
  }
});

export default router;
