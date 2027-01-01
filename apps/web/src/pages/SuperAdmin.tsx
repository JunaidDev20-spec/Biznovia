import { useEffect, useState } from "react";
import { api } from "../lib/api.ts";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Input,
  PageHeader,
  Spinner,
} from "../components/ui.tsx";

interface Institution {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
  _count?: { users: number; enterprisePrograms: number; institutionStudents: number };
}

interface InstitutionAdmin {
  id: string;
  name: string;
  username: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}

interface DashboardStats {
  institutions: number;
  activeInstitutions: number;
  suspendedInstitutions: number;
  users: number;
  institutionAdmins: number;
  activeUsers: number;
}

export default function SuperAdmin() {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [savingInstitution, setSavingInstitution] = useState(false);
  const [institutionActionId, setInstitutionActionId] = useState("");
  const [dashboard, setDashboard] = useState<DashboardStats | null>(null);
  const [selectedInstitutionId, setSelectedInstitutionId] = useState("");
  const [admins, setAdmins] = useState<InstitutionAdmin[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [adminNotice, setAdminNotice] = useState("");
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminActionId, setAdminActionId] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirmPassword, setAdminConfirmPassword] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [institutionRows, dashboardStats] = await Promise.all([
        api.get<Institution[]>("/api/super-admin/institutions"),
        api.get<DashboardStats>("/api/super-admin/dashboard"),
      ]);
      setInstitutions(institutionRows);
      setDashboard(dashboardStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load institutions");
    } finally {
      setLoading(false);
    }
  };

  const loadAdmins = async (institutionId: string) => {
    setAdminsLoading(true);
    setAdminError("");
    try {
      setAdmins(await api.get<InstitutionAdmin[]>(
        `/api/super-admin/institutions/${institutionId}/admins`,
      ));
    } catch (err) {
      setAdmins([]);
      setAdminError(err instanceof Error ? err.message : "Could not load institution administrators");
    } finally {
      setAdminsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (selectedInstitutionId) void loadAdmins(selectedInstitutionId);
  }, [selectedInstitutionId]);

  const selectedInstitution = institutions.find((institution) => institution.id === selectedInstitutionId) ?? null;

  const createInstitution = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingInstitution) return;
    setSavingInstitution(true);
    setError("");
    setNotice("");
    try {
      await api.post("/api/super-admin/institutions", { name: name.trim(), slug: slug.trim().toLowerCase() });
      setName("");
      setSlug("");
      setNotice("Institution created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create institution");
    } finally {
      setSavingInstitution(false);
    }
  };

  const setInstitutionStatus = async (institution: Institution, status: "ACTIVE" | "SUSPENDED") => {
    if (institutionActionId) return;
    if (status === "SUSPENDED" && !window.confirm(`Suspend ${institution.name}? Institution users will lose access.`)) return;
    setInstitutionActionId(institution.id);
    setError("");
    setNotice("");
    try {
      await api.patch(`/api/super-admin/institutions/${institution.id}/status`, { status });
      setNotice(status === "SUSPENDED" ? "Institution suspended." : "Institution activated.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update institution");
    } finally {
      setInstitutionActionId("");
    }
  };

  const openAdmins = (institution: Institution) => {
    setSelectedInstitutionId(institution.id);
    setAdminNotice("");
    setAdminError("");
  };

  const createAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedInstitutionId || savingAdmin) return;
    if (adminPassword !== adminConfirmPassword) {
      setAdminError("Passwords do not match");
      return;
    }
    setSavingAdmin(true);
    setAdminError("");
    setAdminNotice("");
    try {
      await api.post(
        `/api/super-admin/institutions/${selectedInstitutionId}/admins`,
        {
          name: adminName.trim(),
          username: adminUsername.trim().toLowerCase(),
          email: adminEmail.trim().toLowerCase(),
          password: adminPassword,
        },
      );
      setAdminName("");
      setAdminUsername("");
      setAdminEmail("");
      setAdminPassword("");
      setAdminConfirmPassword("");
      setAdminNotice("Institution administrator created.");
      await loadAdmins(selectedInstitutionId);
      await load();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Could not create institution administrator");
    } finally {
      setSavingAdmin(false);
    }
  };

  const setAdminStatus = async (admin: InstitutionAdmin, status: "ACTIVE" | "SUSPENDED") => {
    if (!selectedInstitutionId || adminActionId) return;
    if (status === "SUSPENDED" && !window.confirm(`Suspend ${admin.name}? This account will lose access immediately.`)) return;
    setAdminActionId(admin.id);
    setAdminError("");
    setAdminNotice("");
    try {
      await api.patch(
        `/api/super-admin/institutions/${selectedInstitutionId}/admins/${admin.id}/status`,
        { status },
      );
      setAdminNotice(status === "SUSPENDED" ? "Institution administrator suspended." : "Institution administrator activated.");
      await loadAdmins(selectedInstitutionId);
      await load();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Could not update institution administrator");
    } finally {
      setAdminActionId("");
    }
  };

  const statCards = dashboard
    ? [
        { label: "Institutions", value: dashboard.institutions, detail: "All institutions" },
        { label: "Active", value: dashboard.activeInstitutions, detail: "Accepting users" },
        { label: "Suspended", value: dashboard.suspendedInstitutions, detail: "Access blocked" },
        { label: "Institution Admins", value: dashboard.institutionAdmins, detail: "Platform administrators" },
        { label: "Users", value: dashboard.users, detail: `${dashboard.activeUsers} active accounts` },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="Platform"
        title="Institutions"
        description="Create institutions and manage platform-level access."
      />

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700" role="status">
          {notice}
        </div>
      )}

      {loading ? <Spinner /> : (
        <>
          {dashboard && (
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Platform statistics">
              {statCards.map((stat) => (
                <Card key={stat.label} className="p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">{stat.label}</p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-text-primary">{stat.value.toLocaleString("en-IN")}</p>
                  <p className="mt-1 text-xs text-text-muted">{stat.detail}</p>
                </Card>
              ))}
            </section>
          )}

          <Card>
            <h2 className="text-base font-semibold text-text-primary">Create institution</h2>
            <form className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end" onSubmit={createInstitution}>
              <Input
                id="institution-name"
                label="Institution name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={256}
              />
              <Input
                id="institution-slug"
                label="Slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
                required
                minLength={2}
                maxLength={64}
                pattern="[a-z0-9-]+"
                helper="Lowercase letters, numbers, and hyphens only."
              />
              <Button type="submit" disabled={savingInstitution}>
                {savingInstitution ? "Creating..." : "Create institution"}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-text-primary">Institutions</h2>
            {institutions.length === 0 ? (
              <p className="mt-3 text-sm text-text-muted">No institutions found.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-light text-text-muted">
                      <th className="py-2 pr-4">Institution</th>
                      <th className="py-2 pr-4">Slug</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Users</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {institutions.map((institution) => (
                      <tr key={institution.id} className="border-b border-border-light last:border-0">
                        <td className="py-3 pr-4 font-medium text-text-primary">{institution.name}</td>
                        <td className="py-3 pr-4 text-text-secondary">{institution.slug}</td>
                        <td className="py-3 pr-4">
                          <Badge color={institution.status === "ACTIVE" ? "green" : "red"}>{institution.status}</Badge>
                        </td>
                        <td className="py-3 pr-4">{institution._count?.users ?? 0}</td>
                        <td className="py-3">
                          <div className="flex justify-end gap-2">
                            <Button type="button" size="sm" variant="outline" onClick={() => openAdmins(institution)}>
                              {selectedInstitutionId === institution.id ? "Refresh admins" : "Manage admins"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={institution.status === "ACTIVE" ? "danger" : "success"}
                              disabled={institutionActionId === institution.id}
                              onClick={() => void setInstitutionStatus(
                                institution,
                                institution.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                              )}
                            >
                              {institutionActionId === institution.id
                                ? "Saving..."
                                : institution.status === "ACTIVE" ? "Suspend" : "Activate"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {selectedInstitution && (
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Institution administrators</p>
                  <h2 className="mt-1 text-base font-semibold text-text-primary">{selectedInstitution.name}</h2>
                </div>
                <Badge color={selectedInstitution.status === "ACTIVE" ? "green" : "red"}>{selectedInstitution.status}</Badge>
              </div>

              {adminError && <div className="mt-4"><ErrorBanner message={adminError} /></div>}
              {adminNotice && (
                <p className="mt-4 text-sm text-success-700" role="status">{adminNotice}</p>
              )}

              <form className="mt-5 grid gap-3 md:grid-cols-2" onSubmit={createAdmin}>
                <Input
                  id="admin-name"
                  label="Full name"
                  value={adminName}
                  onChange={(event) => setAdminName(event.target.value)}
                  required
                  maxLength={128}
                />
                <Input
                  id="admin-username"
                  label="Username"
                  value={adminUsername}
                  onChange={(event) => setAdminUsername(event.target.value.toLowerCase())}
                  required
                  minLength={3}
                  maxLength={64}
                  pattern="[a-z0-9_]+"
                  helper="Lowercase letters, numbers, and underscores only."
                />
                <Input
                  id="admin-email"
                  label="Email"
                  type="email"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                  required
                />
                <div />
                <Input
                  id="admin-password"
                  label="Password"
                  type="password"
                  value={adminPassword}
                  onChange={(event) => setAdminPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={128}
                />
                <Input
                  id="admin-confirm-password"
                  label="Confirm password"
                  type="password"
                  value={adminConfirmPassword}
                  onChange={(event) => setAdminConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                  maxLength={128}
                />
                <div className="md:col-span-2">
                  <Button type="submit" disabled={savingAdmin}>
                    {savingAdmin ? "Creating..." : "Create administrator"}
                  </Button>
                </div>
              </form>

              {adminsLoading ? <Spinner className="mt-5" /> : (
                <div className="mt-6 overflow-x-auto">
                  {admins.length === 0 ? (
                    <p className="py-4 text-sm text-text-muted">No institution administrators yet.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-border-light text-text-muted">
                          <th className="py-2 pr-4">Name</th>
                          <th className="py-2 pr-4">Username</th>
                          <th className="py-2 pr-4">Email</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {admins.map((admin) => (
                          <tr key={admin.id} className="border-b border-border-light last:border-0">
                            <td className="py-3 pr-4 font-medium">{admin.name}</td>
                            <td className="py-3 pr-4">{admin.username}</td>
                            <td className="py-3 pr-4">{admin.email}</td>
                            <td className="py-3 pr-4">
                              <Badge color={admin.status === "ACTIVE" ? "green" : "red"}>{admin.status}</Badge>
                            </td>
                            <td className="py-3 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant={admin.status === "ACTIVE" ? "danger" : "success"}
                                disabled={adminActionId === admin.id}
                                onClick={() => void setAdminStatus(
                                  admin,
                                  admin.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                                )}
                              >
                                {adminActionId === admin.id
                                  ? "Saving..."
                                  : admin.status === "ACTIVE" ? "Suspend" : "Activate"}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
