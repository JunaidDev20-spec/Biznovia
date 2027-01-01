import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  PageHeader,
  Spinner,
} from "../../components/ui.tsx";

interface Teacher {
  id: string;
  name: string;
  username: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

interface Invitation {
  id: string;
  name: string;
  email: string;
  status: "PENDING" | "ACTIVATED" | "EXPIRED" | "REVOKED";
  expiresAt: string;
  redeemedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface ProvisioningResponse {
  teachers: Teacher[];
  invitations: Invitation[];
}

export default function AdminTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [expiresInHours, setExpiresInHours] = useState("168");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [createdLink, setCreatedLink] = useState("");

  const load = () => {
    setLoading(true);
    api.get<ProvisioningResponse>("/api/admin/teachers")
      .then((data) => {
        setTeachers(data.teachers);
        setInvitations(data.invitations);
        setError("");
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const invite = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    setNotice("");
    setCreatedLink("");
    try {
      const result = await api.post<{ invitation: Invitation; token: string; activationPath: string }>(
        "/api/admin/teachers/invitations",
        { name, email, expiresInHours: Number(expiresInHours) },
      );
      const link = `${window.location.origin}${result.activationPath}`;
      setCreatedLink(link);
      setName("");
      setEmail("");
      setNotice("Teacher invitation created.");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create the invitation");
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (invitationId: string) => {
    setFormError("");
    try {
      await api.post(`/api/admin/teachers/invitations/${invitationId}/revoke`, {});
      setNotice("Invitation revoked.");
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not revoke the invitation");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(createdLink);
      setNotice("Invitation link copied.");
    } catch {
      setFormError("Could not copy the invitation link");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="Institution"
        title="Teachers"
        description="Invite teachers and review account status."
      />

      <Card>
        <h2 className="text-base font-semibold text-text-primary">Invite a teacher</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_180px_auto] md:items-end" onSubmit={invite}>
          <Input id="teacher-name" label="Full name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={128} />
          <Input id="teacher-email" label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Input
            id="teacher-expiry"
            label="Expires in hours"
            type="number"
            value={expiresInHours}
            onChange={(event) => setExpiresInHours(event.target.value)}
            required
            min={1}
            max={720}
          />
          <Button type="submit" disabled={saving}>{saving ? "Inviting..." : "Invite teacher"}</Button>
        </form>
        {formError && <div className="mt-4"><ErrorBanner message={formError} /></div>}
        {notice && <p className="mt-4 text-sm text-success-700" role="status">{notice}</p>}
        {createdLink && (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-light bg-surface-50 p-3 sm:flex-row">
            <Input id="teacher-invite-link" label="Invitation link" value={createdLink} readOnly className="flex-1" />
            <Button type="button" variant="outline" onClick={() => void copyLink()}>Copy link</Button>
          </div>
        )}
      </Card>

      {loading ? <Spinner /> : (
        <>
          {error && <ErrorBanner message={error} />}
          <Card>
            <h2 className="text-base font-semibold text-text-primary">Accounts</h2>
            {teachers.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">No teacher accounts yet.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-light text-text-muted">
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Username</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teachers.map((teacher) => (
                      <tr key={teacher.id} className="border-b border-border-light last:border-0">
                        <td className="py-3 pr-4 font-medium">{teacher.name}</td>
                        <td className="py-3 pr-4">{teacher.email}</td>
                        <td className="py-3 pr-4">{teacher.username}</td>
                        <td className="py-3">
                          <Badge color={teacher.status === "ACTIVE" ? "green" : "red"}>{teacher.status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-text-primary">Invitations</h2>
            {invitations.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">No teacher invitations yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {invitations.map((invitation) => (
                  <div key={invitation.id} className="flex flex-col gap-3 rounded-lg border border-border-light p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-text-primary">{invitation.name}</p>
                      <p className="text-sm text-text-muted">{invitation.email}</p>
                      <p className="mt-1 text-xs text-text-muted">Expires {new Date(invitation.expiresAt).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge color={
                        invitation.status === "ACTIVATED" ? "green"
                          : invitation.status === "PENDING" ? "blue"
                            : invitation.status === "EXPIRED" ? "yellow"
                              : "red"
                      }>
                        {invitation.status}
                      </Badge>
                      {invitation.status === "PENDING" && (
                        <Button type="button" variant="danger" size="sm" onClick={() => void revoke(invitation.id)}>Revoke</Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
