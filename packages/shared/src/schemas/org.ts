import { z } from "zod";

// ---- School ----

export const createSchoolSchema = z.object({
  name: z.string().min(1).max(256),
  slug: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, {
      message: "Slug may only contain lowercase letters, numbers and hyphens",
    }),
});

export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;

export const createInstitutionAdminSchema = z.object({
  name: z.string().trim().min(1).max(128),
  username: z.string().trim().min(3).max(64).regex(/^[a-z0-9_]+$/, {
    message: "Username may only contain lowercase letters, numbers and underscores",
  }),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8).max(128),
});

export type CreateInstitutionAdminInput = z.infer<typeof createInstitutionAdminSchema>;

export const updateInstitutionStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export type UpdateInstitutionStatusInput = z.infer<typeof updateInstitutionStatusSchema>;

export const updateInstitutionAdminStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

// ---- Cohort ----

export const createCohortSchema = z.object({
  name: z.string().min(1).max(128),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export type CreateCohortInput = z.infer<typeof createCohortSchema>;

// ---- Team ----

export const createTeamSchema = z.object({
  cohortId: z.string().uuid(),
  name: z.string().min(1).max(128),
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;

// ---- Student Invitation ----

export const createInvitationSchema = z.object({
  cohortId: z.string().uuid(),
  teamId: z.string().uuid().optional(),
  expiresInHours: z.number().int().min(1).max(720).default(72),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

// Body-only variant (cohortId comes from the URL param).
export const createInvitationBodySchema = z.object({
  teamId: z.string().uuid().optional(),
  expiresInHours: z.number().int().min(1).max(720).default(72),
});

export type CreateInvitationBody = z.infer<typeof createInvitationBodySchema>;

// ---- Team Membership ----

export const addTeamMemberSchema = z.object({
  userId: z.string().uuid(),
});

export type AddTeamMemberInput = z.infer<typeof addTeamMemberSchema>;

// Body-only variant for team creation (cohortId comes from URL).
export const createTeamBodySchema = z.object({
  name: z.string().min(1).max(128),
});

export type CreateTeamBody = z.infer<typeof createTeamBodySchema>;
