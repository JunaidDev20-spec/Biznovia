import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api.ts";
import { useAuth } from "../lib/useAuth.ts";
import { Button, Card, ErrorBanner, Input, Spinner } from "../components/ui.tsx";

interface Preview {
  status: "VALID" | "INVALID" | "REVOKED" | "REDEEMED" | "EXPIRED" | "PROGRAM_CLOSED";
  schoolName?: string;
  programName?: string;
  cohortName?: string;
  teamName?: string | null;
  studentName?: string;
  expiresAt?: string;
}

export default function RegisterStudent() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { establishSession } = useAuth();
  const token = searchParams.get("token")?.trim() ?? "";
  const [preview, setPreview] = useState<Preview | null>(() => token ? null : { status: "INVALID" });
  const [loading, setLoading] = useState(() => Boolean(token));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    api.get<Preview>(`/api/auth/register-student/preview?token=${encodeURIComponent(token)}`)
      .then((value) => { if (active) setPreview(value); })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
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
      const result = await api.post<{ token: string }>("/api/auth/activate-student", {
        invitationToken: token,
        username,
        email,
        password,
      });
      await establishSession(result.token);
      navigate("/student", { replace: true });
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
        : preview?.status === "REDEEMED"
          ? "This invitation has already been used"
          : preview?.status === "PROGRAM_CLOSED"
            ? "This program is not accepting enrollments"
            : "Invalid registration link";
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-50 p-4">
        <Card className="w-full max-w-md text-center">
          <h1 className="text-xl font-semibold text-text-primary">{title}</h1>
          <p className="mt-2 text-sm text-text-muted">Ask your teacher or institution administrator for a new invitation.</p>
          <Button type="button" variant="outline" className="mt-5" onClick={() => navigate("/login")}>Go to login</Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-50 p-4">
      <Card className="w-full max-w-lg">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Student account activation</p>
        <h1 className="mt-1 text-2xl font-bold text-text-primary">Activate your account</h1>
        <dl className="mt-4 grid gap-3 rounded-lg border border-border-light bg-surface-50 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-text-muted">Institution</dt><dd className="font-medium">{preview.schoolName}</dd></div>
          <div><dt className="text-text-muted">Program</dt><dd className="font-medium">{preview.programName}</dd></div>
          <div><dt className="text-text-muted">Student</dt><dd className="font-medium">{preview.studentName}</dd></div>
          <div><dt className="text-text-muted">Cohort</dt><dd className="font-medium">{preview.cohortName}{preview.teamName ? ` / ${preview.teamName}` : ""}</dd></div>
        </dl>
        {error && <div className="mt-4"><ErrorBanner message={error} /></div>}
        <form className="mt-5 space-y-3" onSubmit={activate}>
          <Input id="student-username" label="Username" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} required minLength={3} maxLength={64} pattern="[a-z0-9_]+" helper="Lowercase letters, numbers, and underscores only." />
          <Input id="student-email" label="Personal email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Input id="student-password" label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} />
          <Input id="student-confirm-password" label="Confirm password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} maxLength={128} />
          <Button type="submit" disabled={submitting} className="w-full">{submitting ? "Activating…" : "Activate account"}</Button>
        </form>
      </Card>
    </main>
  );
}
