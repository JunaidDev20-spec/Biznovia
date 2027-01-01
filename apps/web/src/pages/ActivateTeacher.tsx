import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.ts";
import { useAuth } from "../lib/useAuth.ts";
import { Button, Card, ErrorBanner, Input, Spinner } from "../components/ui.tsx";

interface Preview {
  status: "VALID" | "INVALID" | "REVOKED" | "ACTIVATED" | "EXPIRED";
  schoolName?: string;
  teacherName?: string;
  email?: string;
  expiresAt?: string;
}

export default function ActivateTeacher() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { establishSession } = useAuth();
  const hashToken = new URLSearchParams(location.hash.startsWith("#") ? location.hash.slice(1) : location.hash)
    .get("token")
    ?.trim() ?? "";
  const legacyToken = searchParams.get("token")?.trim() ?? "";
  const token = hashToken || legacyToken;
  const [preview, setPreview] = useState<Preview | null>(token ? null : { status: "INVALID" });
  const [loading, setLoading] = useState(Boolean(token));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!token) return;
    window.history.replaceState({}, document.title, window.location.pathname);
    let active = true;
    api.post<Preview>("/api/auth/activate-teacher/preview", { invitationToken: token })
      .then((value) => { if (active) setPreview(value); })
      .catch((err: Error) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const activate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.post<{ token: string }>("/api/auth/activate-teacher", {
        invitationToken: token,
        username,
        password,
      });
      await establishSession(result.token);
      navigate("/teacher", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not activate your account");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Spinner className="min-h-screen" />;

  if (preview?.status !== "VALID") {
    const title = preview?.status === "EXPIRED"
      ? "This invitation has expired"
      : preview?.status === "REVOKED"
        ? "This invitation has been revoked"
        : preview?.status === "ACTIVATED"
          ? "This invitation has already been used"
          : "Invalid activation link";
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-50 p-4">
        <Card className="w-full max-w-md text-center">
          <h1 className="text-xl font-semibold text-text-primary">{title}</h1>
          <p className="mt-2 text-sm text-text-muted">Ask your institution administrator for a new invitation.</p>
          <Button type="button" variant="outline" className="mt-5" onClick={() => navigate("/login")}>Go to login</Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-50 p-4">
      <Card className="w-full max-w-lg">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Teacher account activation</p>
        <h1 className="mt-1 text-2xl font-bold text-text-primary">Activate your account</h1>
        <dl className="mt-4 grid gap-3 rounded-lg border border-border-light bg-surface-50 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-text-muted">Institution</dt><dd className="font-medium">{preview.schoolName}</dd></div>
          <div><dt className="text-text-muted">Teacher</dt><dd className="font-medium">{preview.teacherName}</dd></div>
          <div className="sm:col-span-2"><dt className="text-text-muted">Email</dt><dd className="font-medium">{preview.email}</dd></div>
        </dl>
        {error && <div className="mt-4"><ErrorBanner message={error} /></div>}
        <form className="mt-5 space-y-3" onSubmit={activate}>
          <Input id="teacher-username" label="Username" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} required minLength={3} maxLength={64} pattern="[a-z0-9_]+" helper="Lowercase letters, numbers, and underscores only." />
          <Input id="teacher-password" label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} />
          <Input id="teacher-confirm-password" label="Confirm password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} maxLength={128} />
          <Button type="submit" disabled={submitting} className="w-full">{submitting ? "Activating..." : "Activate account"}</Button>
        </form>
      </Card>
    </main>
  );
}
