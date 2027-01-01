import { createContext } from "react";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: "SUPER_ADMIN" | "ADMIN" | "TEACHER" | "STUDENT";
  schoolId: string;
  status: string;
  mustChangePassword?: boolean;
  school: { name: string; slug: string };
}

export interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
  establishSession: (token: string) => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);