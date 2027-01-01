import { Router } from "express";
import { failure, paramId, success } from "../lib/api-response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { createIdeaSubmissionSchema, updateIdeaSubmissionSchema } from "@biznovia/shared";
import * as teamService from "../services/team.js";
import * as programService from "../services/program.js";
import * as ideaSubmissionService from "../services/idea-submission.js";
import prisma from "../lib/prisma.js";

const router = Router();

router.use(requireAuth, requireRole("STUDENT"));

// GET /api/students/me/team
router.get("/me/team", async (req, res, next) => {
  try {
    const teams = await teamService.getStudentTeams(req.user!.userId, req.user!.schoolId);
    return success(res, teams);
  } catch (err) {
    next(err);
  }
});

// GET /api/students/cohorts
router.get("/cohorts", async (req, res, next) => {
  try {
    const teams = await teamService.getStudentTeams(req.user!.userId, req.user!.schoolId);
    return success(res, teams);
  } catch (err) {
    next(err);
  }
});

router.get("/me/profile", async (req, res, next) => {
  try {
    const student = await prisma.user.findUnique({
      where: { id_schoolId: { id: req.user!.userId, schoolId: req.user!.schoolId } },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        status: true,
        mustChangePassword: true,
        school: { select: { name: true } },
        institutionStudent: {
          select: {
            studentCode: true,
            fullName: true,
            classGrade: true,
            section: true,
            status: true,
          },
        },
      },
    });
    if (!student) return res.status(404).json({ success: false, error: { message: "Student not found" } });
    return success(res, {
      name: student.name,
      studentId: student.institutionStudent?.studentCode ?? student.username,
      institution: student.school.name,
      email: student.email,
      accountStatus: student.status,
      mustChangePassword: student.mustChangePassword,
      academic: student.institutionStudent
        ? { classGrade: student.institutionStudent.classGrade, section: student.institutionStudent.section }
        : null,
      rosterStatus: student.institutionStudent?.status ?? null,
    });
  } catch (err) {
    next(err);
  }
});

// ── Student Program Discovery & Selection ─────────────────────────────────────

router.get("/programs", async (req, res, next) => {
  try {
    const programs = await programService.listPublishedProgramsForStudent(
      req.user!.schoolId,
      req.user!.userId,
    );
    return success(res, programs);
  } catch (err) {
    next(err);
  }
});

router.get("/programs/:id", async (req, res, next) => {
  try {
    const program = await programService.getPublishedProgramForStudent(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, program);
  } catch (err) {
    next(err);
  }
});

router.post("/programs/:id/select", async (req, res, next) => {
  try {
    const enrollment = await programService.selectProgramForStudent(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, enrollment, 201);
  } catch (err) {
    next(err);
  }
});

// ── Student Idea Submissions & Tracking ───────────────────────────────────────

router.get("/ideas", async (req, res, next) => {
  try {
    const programId = typeof req.query.programId === "string" ? req.query.programId : undefined;
    const ideas = await ideaSubmissionService.listMyIdeaSubmissions(
      req.user!.schoolId,
      req.user!.userId,
      programId,
    );
    return success(res, ideas);
  } catch (err) {
    next(err);
  }
});

router.post("/ideas", async (req, res, next) => {
  try {
    const parsed = createIdeaSubmissionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const idea = await ideaSubmissionService.createIdeaSubmission(
      req.user!.schoolId,
      req.user!.userId,
      parsed.data,
    );
    return success(res, idea, 201);
  } catch (err) {
    next(err);
  }
});

router.get("/ideas/:id", async (req, res, next) => {
  try {
    const idea = await ideaSubmissionService.getMyIdeaSubmission(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, idea);
  } catch (err) {
    next(err);
  }
});

router.patch("/ideas/:id", async (req, res, next) => {
  try {
    const parsed = updateIdeaSubmissionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return failure(res, parsed.error.issues[0]?.message ?? "Invalid request", 400);
    }
    const idea = await ideaSubmissionService.updateIdeaSubmission(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
      parsed.data,
    );
    return success(res, idea);
  } catch (err) {
    next(err);
  }
});

router.post("/ideas/:id/submit", async (req, res, next) => {
  try {
    const idea = await ideaSubmissionService.submitIdeaSubmission(
      req.user!.schoolId,
      req.user!.userId,
      paramId(req),
    );
    return success(res, idea);
  } catch (err) {
    next(err);
  }
});

export default router;
