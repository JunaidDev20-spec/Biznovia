import type { AuthUser } from "./auth-context.ts";

/**
 * Canonical mapping from an authenticated user's role to their dashboard path.
 * Matches the existing role routes registered in App.tsx.
 */
export function getRoleHome(role: AuthUser["role"]): "/admin" | "/teacher" | "/student" {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/teacher";
    case "STUDENT":
    default:
      return "/student";
  }
}
