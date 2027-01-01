import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { useAuth } from "../../lib/useAuth.ts";
import { Badge, Button, Card, ErrorBanner, Input, PageHeader, Spinner } from "../../components/ui.tsx";

interface ProfileData {
  name: string;
  studentId: string;
  institution: string;
  email: string;
  accountStatus: string;
  mustChangePassword: boolean;
  academic: { classGrade: string; section: string | null } | null;
  rosterStatus: string | null;
}

export default function StudentProfile() {
  const { refresh } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<ProfileData>("/api/students/me/profile")
      .then(setProfile)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader breadcrumb="Student Account" title="Profile" description="View your account information and secure your password." />
      {error && <ErrorBanner message={error} />}
      {notice && <div className="rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700">{notice}</div>}
      {loading ? <Spinner className="my-10" /> : profile && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Account profile</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-text-muted">Name</dt><dd className="font-medium">{profile.name}</dd></div>
              <div><dt className="text-text-muted">Student ID</dt><dd className="font-medium">{profile.studentId}</dd></div>
              <div><dt className="text-text-muted">Institution</dt><dd>{profile.institution}</dd></div>
              <div><dt className="text-text-muted">Gmail</dt><dd>{profile.email}</dd></div>
              <div><dt className="text-text-muted">Account status</dt><dd><Badge color={profile.accountStatus === "ACTIVE" ? "green" : "yellow"}>{profile.accountStatus}</Badge></dd></div>
              {profile.academic && <div><dt className="text-text-muted">Academic information</dt><dd>Class {profile.academic.classGrade}{profile.academic.section ? ` / ${profile.academic.section}` : ""}</dd></div>}
              {profile.rosterStatus && <div><dt className="text-text-muted">Roster status</dt><dd>{profile.rosterStatus}</dd></div>}
            </dl>
          </Card>
          <Card className="p-5">
            {profile.mustChangePassword && (
              <div className="mb-4 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700">
                You must change your temporary password before accessing the rest of the student dashboard.
              </div>
            )}
            <h2 className="text-lg font-semibold">Change password</h2>
            <form className="mt-4 space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              setSaving(true);
              setError("");
              setNotice("");
              try {
                await api.post("/api/auth/change-password", { currentPassword, newPassword, confirmPassword });
                setCurrentPassword("");
                setNewPassword("");
                setConfirmPassword("");
                await refresh();
                setProfile((current) => current ? { ...current, mustChangePassword: false } : current);
                setNotice("Password changed successfully.");
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not change password");
              } finally {
                setSaving(false);
              }
            }}>
              <Input id="current-password" label="Current password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              <Input id="new-password" label="New password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              <Input id="confirm-password" label="Confirm new password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
              <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Change password"}</Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
