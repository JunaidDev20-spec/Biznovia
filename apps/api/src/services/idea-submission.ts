import prisma from "../lib/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { writeAuditTx } from "./audit.js";
import { assertStudentActiveEnrollment } from "./program.js";
import type { IdeaSubmissionStatus } from "@prisma/client";

function requireNonEmpty(value: string, label: string) {
  if (!value || !value.trim()) {
    throw badRequest(`${label} is required`);
  }
}

const ideaInclude = {
  program: {
    select: {
      id: true,
      name: true,
      status: true,
      academicYear: { select: { id: true, name: true } },
    },
  },
  student: {
    select: {
      id: true,
      name: true,
      username: true,
      institutionStudent: {
        select: { studentCode: true, classGrade: true, section: true },
      },
    },
  },
  reviewedBy: { select: { id: true, name: true } },
  reviewHistory: {
    include: {
      reviewer: { select: { id: true, name: true, role: true } },
    },
    orderBy: { reviewedAt: "desc" as const },
  },
  businessPlan: {
    select: { id: true, name: true, status: true },
  },
} as const;

export async function listMyIdeaSubmissions(
  schoolId: string,
  studentId: string,
  programId?: string,
) {
  return prisma.ideaSubmission.findMany({
    where: {
      schoolId,
      studentId,
      ...(programId ? { programId } : {}),
    },
    include: ideaInclude,
    orderBy: { updatedAt: "desc" },
  });
}

export async function getMyIdeaSubmission(
  schoolId: string,
  studentId: string,
  id: string,
) {
  const idea = await prisma.ideaSubmission.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: ideaInclude,
  });
  if (!idea) throw notFound("Idea submission not found");
  if (idea.studentId !== studentId) {
    throw forbidden("You can only access your own idea submissions");
  }
  return idea;
}

export async function createIdeaSubmission(
  schoolId: string,
  studentId: string,
  data: {
    programId: string;
    title: string;
    problemStatement: string;
    proposedSolution: string;
    innovationDescription: string;
    expectedImpact: string;
    supportingInfo?: string;
  },
) {
  requireNonEmpty(data.title, "Idea title");
  requireNonEmpty(data.problemStatement, "Problem statement");
  requireNonEmpty(data.proposedSolution, "Proposed solution");
  requireNonEmpty(data.innovationDescription, "Description of the innovation");
  requireNonEmpty(data.expectedImpact, "Expected impact or outcome");

  const title = data.title.trim();

  try {
    return await prisma.$transaction(async (tx) => {
      const program = await tx.enterpriseProgram.findUnique({
        where: { id_schoolId: { id: data.programId, schoolId } },
        select: { id: true, status: true },
      });
      if (!program || program.status === "DRAFT") {
        throw notFound("Program not found");
      }
      if (program.status !== "ACTIVE") {
        throw conflict("Ideas can only be submitted for active published programs");
      }

      await assertStudentActiveEnrollment(tx, schoolId, data.programId, studentId);

      const duplicate = await tx.ideaSubmission.findFirst({
        where: {
          schoolId,
          programId: data.programId,
          studentId,
          title: { equals: title, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw conflict("You already have an idea with this title in the selected program");
      }

      const created = await tx.ideaSubmission.create({
        data: {
          schoolId,
          programId: data.programId,
          studentId,
          title,
          problemStatement: data.problemStatement.trim(),
          proposedSolution: data.proposedSolution.trim(),
          innovationDescription: data.innovationDescription.trim(),
          expectedImpact: data.expectedImpact.trim(),
          supportingInfo: data.supportingInfo?.trim() || null,
          status: "DRAFT",
        },
        include: ideaInclude,
      });

      await writeAuditTx(tx, {
        schoolId,
        actorId: studentId,
        action: "CREATE",
        entityType: "IDEA_SUBMISSION",
        entityId: created.id,
        metadata: { programId: data.programId, studentId, status: created.status },
      });

      return created;
    });
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      throw conflict("You already have an idea with this title in the selected program");
    }
    throw err;
  }
}

export async function updateIdeaSubmission(
  schoolId: string,
  studentId: string,
  id: string,
  data: {
    title?: string;
    problemStatement?: string;
    proposedSolution?: string;
    innovationDescription?: string;
    expectedImpact?: string;
    supportingInfo?: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.ideaSubmission.findUnique({
      where: { id_schoolId: { id, schoolId } },
    });
    if (!existing) throw notFound("Idea submission not found");
    if (existing.studentId !== studentId) {
      throw forbidden("You can only edit your own idea submissions");
    }
    if (!["DRAFT", "REVISION_REQUESTED"].includes(existing.status)) {
      throw conflict("Only draft or revision-requested ideas can be edited");
    }

    const nextTitle = data.title !== undefined ? data.title.trim() : existing.title;
    requireNonEmpty(nextTitle, "Idea title");

    if (nextTitle.toLowerCase() !== existing.title.toLowerCase()) {
      const duplicate = await tx.ideaSubmission.findFirst({
        where: {
          schoolId,
          programId: existing.programId,
          studentId,
          id: { not: id },
          title: { equals: nextTitle, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw conflict("You already have an idea with this title in the selected program");
      }
    }

    const problemStatement =
      data.problemStatement !== undefined ? data.problemStatement.trim() : existing.problemStatement;
    const proposedSolution =
      data.proposedSolution !== undefined ? data.proposedSolution.trim() : existing.proposedSolution;
    const innovationDescription =
      data.innovationDescription !== undefined
        ? data.innovationDescription.trim()
        : existing.innovationDescription;
    const expectedImpact =
      data.expectedImpact !== undefined ? data.expectedImpact.trim() : existing.expectedImpact;

    requireNonEmpty(problemStatement, "Problem statement");
    requireNonEmpty(proposedSolution, "Proposed solution");
    requireNonEmpty(innovationDescription, "Description of the innovation");
    requireNonEmpty(expectedImpact, "Expected impact or outcome");

    const updated = await tx.ideaSubmission.update({
      where: { id_schoolId: { id, schoolId } },
      data: {
        title: nextTitle,
        problemStatement,
        proposedSolution,
        innovationDescription,
        expectedImpact,
        supportingInfo:
          data.supportingInfo !== undefined
            ? data.supportingInfo.trim() || null
            : existing.supportingInfo,
      },
      include: ideaInclude,
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "UPDATE",
      entityType: "IDEA_SUBMISSION",
      entityId: id,
      metadata: { programId: existing.programId, studentId, status: updated.status },
    });

    return updated;
  });
}

export async function submitIdeaSubmission(
  schoolId: string,
  studentId: string,
  id: string,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.ideaSubmission.findUnique({
      where: { id_schoolId: { id, schoolId } },
      include: { program: { select: { id: true, status: true } } },
    });
    if (!existing) throw notFound("Idea submission not found");
    if (existing.studentId !== studentId) {
      throw forbidden("You can only submit your own idea submissions");
    }
    if (!["DRAFT", "REVISION_REQUESTED"].includes(existing.status)) {
      throw conflict("Only draft or revision-requested ideas can be submitted");
    }
    if (existing.program.status !== "ACTIVE") {
      throw conflict("Ideas can only be submitted for active published programs");
    }

    await assertStudentActiveEnrollment(tx, schoolId, existing.programId, studentId);

    requireNonEmpty(existing.title, "Idea title");
    requireNonEmpty(existing.problemStatement, "Problem statement");
    requireNonEmpty(existing.proposedSolution, "Proposed solution");
    requireNonEmpty(existing.innovationDescription, "Description of the innovation");
    requireNonEmpty(existing.expectedImpact, "Expected impact or outcome");

    const claimed = await tx.ideaSubmission.updateMany({
      where: {
        id,
        schoolId,
        studentId,
        status: { in: ["DRAFT", "REVISION_REQUESTED"] },
      },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      throw conflict("Idea submission status changed before submission");
    }

    await writeAuditTx(tx, {
      schoolId,
      actorId: studentId,
      action: "UPDATE",
      entityType: "IDEA_SUBMISSION",
      entityId: id,
      metadata: {
        event: "SUBMITTED",
        programId: existing.programId,
        status: "SUBMITTED",
      },
    });

    return tx.ideaSubmission.findUniqueOrThrow({
      where: { id_schoolId: { id, schoolId } },
      include: ideaInclude,
    });
  });
}

// ── Teacher & Admin Idea Review (Batch 2) ─────────────────────────────────────

async function getTeacherAssignedProgramIds(schoolId: string, teacherId: string) {
  const assignments = await prisma.teacherProgramAssignment.findMany({
    where: { schoolId, teacherId },
    select: { programId: true },
  });
  return assignments.map((a) => a.programId);
}

export async function listIdeasForReview(
  schoolId: string,
  role: string,
  userId: string,
  filters?: {
    programId?: string;
    status?: string;
    q?: string;
  },
) {
  if (role !== "TEACHER" && role !== "ADMIN") {
    throw forbidden("Only teachers and administrators can review idea submissions");
  }

  let allowedProgramIds: string[] | undefined;
  if (role === "TEACHER") {
    allowedProgramIds = await getTeacherAssignedProgramIds(schoolId, userId);
    if (filters?.programId && !allowedProgramIds.includes(filters.programId)) {
      throw forbidden("You are not assigned to this program");
    }
    if (allowedProgramIds.length === 0) {
      return [];
    }
  }

  const validStatuses: IdeaSubmissionStatus[] = [
    "SUBMITTED",
    "UNDER_REVIEW",
    "APPROVED",
    "REJECTED",
    "REVISION_REQUESTED",
  ];
  const requestedStatus =
    filters?.status && validStatuses.includes(filters.status as IdeaSubmissionStatus)
      ? (filters.status as IdeaSubmissionStatus)
      : undefined;

  const q = filters?.q?.trim();

  return prisma.ideaSubmission.findMany({
    where: {
      schoolId,
      ...(allowedProgramIds ? { programId: { in: allowedProgramIds } } : {}),
      ...(filters?.programId ? { programId: filters.programId } : {}),
      status: requestedStatus ?? { in: validStatuses },
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { student: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: ideaInclude,
    orderBy: [{ submittedAt: "desc" }, { updatedAt: "desc" }],
  });
}

export async function getIdeaForReview(
  schoolId: string,
  role: string,
  userId: string,
  id: string,
) {
  if (role !== "TEACHER" && role !== "ADMIN") {
    throw forbidden("Only teachers and administrators can review idea submissions");
  }

  const idea = await prisma.ideaSubmission.findUnique({
    where: { id_schoolId: { id, schoolId } },
    include: ideaInclude,
  });
  if (!idea || idea.status === "DRAFT") {
    throw notFound("Idea submission not found");
  }

  if (role === "TEACHER") {
    const assignment = await prisma.teacherProgramAssignment.findUnique({
      where: { programId_teacherId: { programId: idea.programId, teacherId: userId } },
      select: { id: true },
    });
    if (!assignment) {
      throw forbidden("You are not assigned to this program");
    }
  }

  return idea;
}

export type IdeaReviewDecision = "START_REVIEW" | "APPROVE" | "REJECT" | "REQUEST_REVISION";

export async function reviewIdeaSubmission(
  schoolId: string,
  role: string,
  reviewerId: string,
  id: string,
  decision: IdeaReviewDecision,
  feedback?: string,
) {
  if (role !== "TEACHER" && role !== "ADMIN") {
    throw forbidden("Only teachers and administrators can review idea submissions");
  }

  const trimmedFeedback = feedback?.trim() || undefined;
  if ((decision === "REJECT" || decision === "REQUEST_REVISION") && (!trimmedFeedback || trimmedFeedback.length < 3)) {
    throw badRequest("Feedback is required when rejecting or requesting revisions");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.ideaSubmission.findUnique({
      where: { id_schoolId: { id, schoolId } },
      select: {
        id: true,
        programId: true,
        studentId: true,
        status: true,
        feedback: true,
      },
    });
    if (!existing) throw notFound("Idea submission not found");

    if (role === "TEACHER") {
      const assignment = await tx.teacherProgramAssignment.findUnique({
        where: { programId_teacherId: { programId: existing.programId, teacherId: reviewerId } },
        select: { id: true },
      });
      if (!assignment) {
        throw forbidden("You are not assigned to this program");
      }
    }

    if (decision === "START_REVIEW") {
      if (existing.status !== "SUBMITTED") {
        throw conflict("Only newly submitted ideas can be moved to under review");
      }
    } else if (!["SUBMITTED", "UNDER_REVIEW"].includes(existing.status)) {
      throw conflict("Only submitted or under-review ideas can be reviewed");
    }

    const nextStatusMap: Record<IdeaReviewDecision, IdeaSubmissionStatus> = {
      START_REVIEW: "UNDER_REVIEW",
      APPROVE: "APPROVED",
      REJECT: "REJECTED",
      REQUEST_REVISION: "REVISION_REQUESTED",
    };
    const nextStatus = nextStatusMap[decision];
    const now = new Date();

    const claimed = await tx.ideaSubmission.updateMany({
      where: {
        id,
        schoolId,
        status: existing.status,
      },
      data: {
        status: nextStatus,
        reviewedById: reviewerId,
        reviewedAt: now,
        ...(trimmedFeedback !== undefined ? { feedback: trimmedFeedback } : {}),
      },
    });
    if (claimed.count === 0) {
      throw conflict("Idea submission status changed before review could be recorded");
    }

    await tx.ideaReviewHistory.create({
      data: {
        schoolId,
        ideaSubmissionId: id,
        reviewerId,
        previousStatus: existing.status,
        newStatus: nextStatus,
        feedback: trimmedFeedback ?? null,
        reviewedAt: now,
      },
    });

    await writeAuditTx(tx, {
      schoolId,
      actorId: reviewerId,
      action: "UPDATE",
      entityType: "IDEA_SUBMISSION",
      entityId: id,
      metadata: {
        event: decision,
        previousStatus: existing.status,
        status: nextStatus,
        programId: existing.programId,
      },
    });

    return tx.ideaSubmission.findUniqueOrThrow({
      where: { id_schoolId: { id, schoolId } },
      include: ideaInclude,
    });
  });
}
