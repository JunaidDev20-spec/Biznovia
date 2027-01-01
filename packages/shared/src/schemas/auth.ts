import { z } from "zod";

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(254)
  .email("Enter a valid email address");

export const loginSchema = z.object({
  email: emailField.optional(),
  identifier: z.string().trim().min(1).max(128).optional(),
  password: z.string().min(1).max(128),
  // Optional: when provided, scopes the lookup to a single school.
  // When omitted, the server tries all users with the given email.
  schoolSlug: z.string().max(64).optional(),
}).refine((value) => value.email !== undefined || value.identifier !== undefined, {
  message: "Email address or Student ID is required",
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerStudentSchema = z.object({
  invitationToken: z.string().min(1),
  name: z.string().min(1).max(128),
  username: z.string().min(3).max(64).regex(/^[a-z0-9_]+$/, {
    message: "Username may only contain lowercase letters, numbers and underscores",
  }),
  email: emailField,
  password: z.string().min(8).max(128),
});

export type RegisterStudentInput = z.infer<typeof registerStudentSchema>;

export const activateStudentSchema = z.object({
  invitationToken: z.string().trim().min(1).max(256),
  username: z.string().trim().min(3).max(64).regex(/^[a-z0-9_]+$/, {
    message: "Username may only contain lowercase letters, numbers and underscores",
  }),
  email: emailField,
  password: z.string().min(8).max(128),
});

export type ActivateStudentInput = z.infer<typeof activateStudentSchema>;

export const inviteTeacherSchema = z.object({
  name: z.string().trim().min(1).max(128),
  email: emailField,
  expiresInHours: z.number().int().min(1).max(720).default(168),
});

export type InviteTeacherInput = z.infer<typeof inviteTeacherSchema>;

export const activateTeacherSchema = z.object({
  invitationToken: z.string().trim().min(1).max(256),
  username: z.string().trim().min(3).max(64).regex(/^[a-z0-9_]+$/, {
    message: "Username may only contain lowercase letters, numbers and underscores",
  }),
  password: z.string().min(8).max(128),
});

export type ActivateTeacherInput = z.infer<typeof activateTeacherSchema>;
