import { z } from "zod";

const uuid = z.string().uuid();
const requiredText = (max = 4000) => z.string().trim().min(1).max(max);
const optionalText = (max = 4000) => z.string().trim().max(max).optional();

export const academicYearStatusSchema = z.enum(["UPCOMING", "ACTIVE", "COMPLETED"]);
export const enterpriseProgramStatusSchema = z.enum(["DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED"]);
export const businessPlanStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
]);
export const guardianConsentStatusSchema = z.enum(["RECORDED", "VERIFIED", "WITHDRAWN"]);

export const guardianConsentVerificationMethodSchema = z.enum([
  "GUARDIAN_CALL",
  "IN_PERSON",
  "ELECTRONIC_DECLARATION",
  "DOCUMENT_REVIEW",
  "OTHER",
]);

export type GuardianConsentVerificationMethod = z.infer<
  typeof guardianConsentVerificationMethodSchema
>;

export const createAcademicYearSchema = z
  .object({
    name: requiredText(128),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
  })
  .refine((value) => new Date(value.endDate) >= new Date(value.startDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type CreateAcademicYearInput = z.infer<typeof createAcademicYearSchema>;

export const updateAcademicYearSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    status: academicYearStatusSchema.optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      new Date(value.endDate) >= new Date(value.startDate),
    {
      message: "End date must be on or after start date",
      path: ["endDate"],
    },
  );

export type UpdateAcademicYearInput = z.infer<typeof updateAcademicYearSchema>;

export const createEnterpriseProgramSchema = z
  .object({
    academicYearId: uuid,
    name: requiredText(160),
    description: optionalText(2000),
    objectives: optionalText(4000),
    eligibility: optionalText(4000),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    participationRules: optionalText(2000),
    schoolPolicy: optionalText(2000),
    requireGuardianConsent: z.boolean().default(true),
  })
  .refine((value) => new Date(value.endDate) >= new Date(value.startDate), {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export type CreateEnterpriseProgramInput = z.infer<typeof createEnterpriseProgramSchema>;

export const updateEnterpriseProgramSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    description: optionalText(2000),
    objectives: optionalText(4000),
    eligibility: optionalText(4000),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    participationRules: optionalText(2000),
    schoolPolicy: optionalText(2000),
    requireGuardianConsent: z.boolean().optional(),
  })
  .refine(
    (value) =>
      !value.startDate ||
      !value.endDate ||
      new Date(value.endDate) >= new Date(value.startDate),
    {
      message: "End date must be on or after start date",
      path: ["endDate"],
    },
  );

export type UpdateEnterpriseProgramInput = z.infer<typeof updateEnterpriseProgramSchema>;

export const updateEnterpriseProgramStatusSchema = z.object({
  status: enterpriseProgramStatusSchema,
});

export type UpdateEnterpriseProgramStatusInput = z.infer<
  typeof updateEnterpriseProgramStatusSchema
>;

export const assignTeacherSchema = z.object({
  teacherId: uuid,
});

export type AssignTeacherInput = z.infer<typeof assignTeacherSchema>;

export const enrollStudentSchema = z.object({
  studentId: uuid,
});

export type EnrollStudentInput = z.infer<typeof enrollStudentSchema>;

export const institutionStudentStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

const optionalRosterEmail = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value == null) return undefined;
    const trimmed = value.trim().toLowerCase();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  .refine((value) => value === undefined || z.string().email().safeParse(value).success, {
    message: "Enter a valid email address",
  });

export const createInstitutionStudentSchema = z.object({
  studentCode: z.string().trim().min(1).max(64),
  fullName: z.string().trim().min(1).max(128),
  classGrade: z.string().trim().min(1).max(32),
  section: z
    .string()
    .trim()
    .max(32)
    .optional()
    .transform((value) => (value ? value : undefined)),
  email: z.string().trim().toLowerCase().min(1, "Personal email is required").max(254).email("Enter a valid email address"),
});

export type CreateInstitutionStudentInput = z.infer<typeof createInstitutionStudentSchema>;

export const updateInstitutionStudentSchema = z
  .object({
    studentCode: z.string().trim().min(1).max(64).optional(),
    fullName: z.string().trim().min(1).max(128).optional(),
    classGrade: z.string().trim().min(1).max(32).optional(),
    section: z.union([z.string().trim().max(32), z.null()]).optional(),
    email: z.union([z.string(), z.null()]).optional(),
    status: institutionStudentStatusSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.email !== undefined && value.email !== null) {
      const trimmed = value.email.trim().toLowerCase();
      if (trimmed.length > 0 && !z.string().email().safeParse(trimmed).success) {
        ctx.addIssue({ code: "custom", path: ["email"], message: "Enter a valid email address" });
      }
    }
  });

export type UpdateInstitutionStudentInput = z.infer<typeof updateInstitutionStudentSchema>;

export const importInstitutionStudentsSchema = z.object({
  csv: z.string().min(1, "CSV is required").max(500_000),
});

export type ImportInstitutionStudentsInput = z.infer<typeof importInstitutionStudentsSchema>;

export const authorizeStudentsSchema = z.object({
  institutionStudentIds: z
    .array(uuid)
    .min(1, "Select at least one student")
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Select each student only once",
    }),
  programId: uuid,
  cohortId: uuid,
  teamId: z.string().uuid().optional(),
  expiresInHours: z.number().int().min(1).max(720).default(168),
});

export type AuthorizeStudentsInput = z.infer<typeof authorizeStudentsSchema>;

export const provisionStudentsSchema = z.object({
  institutionStudentIds: z
    .array(uuid)
    .min(1, "Select at least one student")
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Select each student only once",
    }),
  programId: uuid.optional(),
  cohortId: uuid.optional(),
  teamId: uuid.optional(),
});

export type ProvisionStudentsInput = z.infer<typeof provisionStudentsSchema>;

export const createProgramInvitationSchema = z.object({
  institutionStudentId: uuid,
  cohortId: uuid,
  teamId: z.string().uuid().optional(),
  expiresInHours: z.number().int().min(1).max(720).default(72),
});

export type CreateProgramInvitationInput = z.infer<
  typeof createProgramInvitationSchema
>;

const moneyPaise = z.number().int().min(0).max(2_000_000_000);

export const businessPlanInputSchema = z.object({
  programId: uuid,
  ideaSubmissionId: uuid.optional(),
  name: requiredText(256),
  description: optionalText(2000),
  productOrService: requiredText(2000),
  targetCustomers: requiredText(2000),
  problemNeed: requiredText(2000),
  valueProposition: requiredText(2000),
  estimatedInvestmentPaise: moneyPaise.optional(),
  expectedSellingPricePaise: moneyPaise.optional(),
  estimatedCostPaise: moneyPaise.optional(),
  expectedRevenuePaise: moneyPaise.optional(),
  objectives: requiredText(2000),
  teamResponsibilities: requiredText(2000),
});

export type BusinessPlanInput = z.infer<typeof businessPlanInputSchema>;

export const reviewBusinessPlanSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT", "REQUEST_CHANGES"]),
  feedback: z.string().trim().max(4000).optional(),
});

export type ReviewBusinessPlanInput = z.infer<typeof reviewBusinessPlanSchema>;

export const ideaSubmissionStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "REVISION_REQUESTED",
]);

export type IdeaSubmissionStatus = z.infer<typeof ideaSubmissionStatusSchema>;

export const createIdeaSubmissionSchema = z.object({
  programId: uuid,
  title: requiredText(200),
  problemStatement: requiredText(4000),
  proposedSolution: requiredText(4000),
  innovationDescription: requiredText(4000),
  expectedImpact: requiredText(4000),
  supportingInfo: optionalText(4000),
});

export type CreateIdeaSubmissionInput = z.infer<typeof createIdeaSubmissionSchema>;

export const updateIdeaSubmissionSchema = z.object({
  title: requiredText(200).optional(),
  problemStatement: requiredText(4000).optional(),
  proposedSolution: requiredText(4000).optional(),
  innovationDescription: requiredText(4000).optional(),
  expectedImpact: requiredText(4000).optional(),
  supportingInfo: optionalText(4000),
});

export type UpdateIdeaSubmissionInput = z.infer<typeof updateIdeaSubmissionSchema>;

export const reviewIdeaSubmissionSchema = z
  .object({
    decision: z.enum(["START_REVIEW", "APPROVE", "REJECT", "REQUEST_REVISION"]),
    feedback: z.string().trim().max(4000).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      (value.decision === "REJECT" || value.decision === "REQUEST_REVISION") &&
      (!value.feedback || value.feedback.trim().length < 3)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["feedback"],
        message: "Feedback is required when rejecting or requesting revisions",
      });
    }
  });

export type ReviewIdeaSubmissionInput = z.infer<typeof reviewIdeaSubmissionSchema>;

export const recordGuardianConsentSchema = z.object({
  programId: uuid,
  studentId: uuid,
  purpose: requiredText(2000),
  policyVersion: requiredText(100),
});

export type RecordGuardianConsentInput = z.infer<typeof recordGuardianConsentSchema>;

export const verifyGuardianConsentSchema = z.object({
  verificationMethod: guardianConsentVerificationMethodSchema,
  verificationEvidence: z.string().trim().min(1).max(2000).optional(),
});

export type VerifyGuardianConsentInput = z.infer<typeof verifyGuardianConsentSchema>;

export const withdrawGuardianConsentSchema = z.object({
  reason: requiredText(2000),
});

export type WithdrawGuardianConsentInput = z.infer<typeof withdrawGuardianConsentSchema>;