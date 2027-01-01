import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { api, setToken, clearToken } from "./api.js";
import { AuthContext, type AuthUser } from "./auth-context.js";

function isValidAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AuthUser>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    (candidate.role === "SUPER_ADMIN" || candidate.role === "ADMIN" || candidate.role === "TEACHER" || candidate.role === "STUDENT")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("youthbiz_token")));
  const authVersionRef = useRef(0);

  const refresh = useCallback(async () => {
    const token = localStorage.getItem("youthbiz_token");
    if (!token) {
      authVersionRef.current += 1;
      setUser(null);
      setLoading(false);
      return;
    }
    const version = ++authVersionRef.current;
    try {
      const me = await api.get<AuthUser>("/api/auth/me");
      if (version !== authVersionRef.current) return;
      if (isValidAuthUser(me)) {
        setUser(me);
      } else {
        clearToken();
        setUser(null);
      }
    } catch {
      if (version !== authVersionRef.current) return;
      clearToken();
      setUser(null);
    } finally {
      if (version === authVersionRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const handleUnauthorized = () => {
      authVersionRef.current += 1;
      clearToken();
      setUser(null);
      setLoading(false);
    };
    window.addEventListener("youthbiz:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("youthbiz:unauthorized", handleUnauthorized);
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await api.post<{ token: string; user: AuthUser }>(
      "/api/auth/login",
      { identifier, password },
    );
    authVersionRef.current += 1;
    setToken(data.token);
    setUser(data.user);
    setLoading(false);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    authVersionRef.current += 1;
    clearToken();
    setUser(null);
    setLoading(false);
  }, []);

  const establishSession = useCallback(async (token: string) => {
    authVersionRef.current += 1;
    setToken(token);
    setLoading(true);
    await refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh, establishSession }}>
      {children}
    </AuthContext.Provider>
  );
}