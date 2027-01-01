import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import { Badge, Button, Input, Select, Skeleton, Icon } from "../../components/ui.tsx";

interface Cohort {
  id: string;
  name: string;
  createdAt: string;
  _count: { teams: number; members: number };
}

interface ProgramOption {
  id: string;
  name: string;
  status: string;
}

interface ProgramTeamMember {
  id: string;
  userId: string;
  user: {
    id: string;
    name: string;
    username: string;
    institutionStudent?: { studentCode: string } | null;
  };
}

interface ProgramTeam {
  id: string;
  name: string;
  members: ProgramTeamMember[];
  _count: { members: number; businesses: number };
}

interface ProgramCohort {
  id: string;
  name: string;
  program: { id: string; name: string; status: string } | null;
  teams: ProgramTeam[];
  _count: { teams: number; members: number };
}

interface ProgramEnrollmentOption {
  id: string;
  status: string;
  student: { id: string; name: string; username: string };
}

interface ProgramReportRow {
  id: string;
  name: string;
  status: string;
  enrolledStudents: number;
  ideas: { total: number; pending: number; approved: number };
  businessPlans: { total: number; submitted: number; approved: number };
  cohorts: number;
  teams: number;
}

function parseCohorts(value: unknown): Cohort[] {
  if (!Array.isArray(value)) {
    throw new Error("Invalid cohort response: expected a list");
  }

  return value.map((cohort, index) => {
    if (
      !cohort ||
      typeof cohort !== "object" ||
      typeof cohort.id !== "string" ||
      typeof cohort.name !== "string" ||
      typeof cohort.createdAt !== "string" ||
      !cohort._count ||
      typeof cohort._count !== "object" ||
      !Number.isSafeInteger(cohort._count.teams) ||
      cohort._count.teams < 0 ||
      !Number.isSafeInteger(cohort._count.members) ||
      cohort._count.members < 0
    ) {
      throw new Error(`Invalid cohort response: cohort ${index + 1} is missing required fields or counts`);
    }

    return cohort as Cohort;
  });
}

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "brand" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", styles[variant])}>
      {children}
    </span>
  );
}

function SectionCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border-light bg-surface shadow-xs", className)}>{children}</div>;
}

export default function TeacherCohorts() {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Program-scoped Cohort & Team management (Batch 3)
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [reportRows, setReportRows] = useState<ProgramReportRow[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [programCohorts, setProgramCohorts] = useState<ProgramCohort[]>([]);
  const [programEnrollments, setProgramEnrollments] = useState<ProgramEnrollmentOption[]>([]);
  const [programCohortName, setProgramCohortName] = useState("");
  const [teamDrafts, setTeamDrafts] = useState<Record<string, string>>({});
  const [memberDrafts, setMemberDrafts] = useState<Record<string, string>>({});
  const [programActionError, setProgramActionError] = useState("");
  const [programBusy, setProgramBusy] = useState(false);

  const loadProgramContext = useCallback(async (programId: string) => {
    if (!programId) {
      setProgramCohorts([]);
      setProgramEnrollments([]);
      return;
    }
    try {
      const [cohortsData, enrollmentsData] = await Promise.all([
        api.get<ProgramCohort[]>(`/api/programs/${programId}/cohorts`),
        api.get<ProgramEnrollmentOption[]>(`/api/programs/${programId}/enrollments`),
      ]);
      setProgramCohorts(Array.isArray(cohortsData) ? cohortsData : []);
      setProgramEnrollments(
        Array.isArray(enrollmentsData)
          ? enrollmentsData.filter((e) => e.status === "ACTIVE")
          : [],
      );
    } catch {
      setProgramCohorts([]);
      setProgramEnrollments([]);
    }
  }, []);

  const load = async () => {
    setError("");
    try {
      const [response, programList, reportList] = await Promise.all([
        api.get<unknown>("/api/cohorts"),
        api.get<ProgramOption[]>("/api/programs").catch(() => [] as ProgramOption[]),
        api.get<ProgramReportRow[]>("/api/programs/report").catch(() => [] as ProgramReportRow[]),
      ]);
      setCohorts(parseCohorts(response));
      const safePrograms = Array.isArray(programList)
        ? programList.filter((p) => p && typeof p.id === "string" && typeof p.name === "string" && typeof p.status === "string")
        : [];
      setPrograms(safePrograms);
      setReportRows(
        Array.isArray(reportList)
          ? reportList.filter((r) => r && typeof r.id === "string" && r.ideas && typeof r.ideas.total === "number")
          : [],
      );
      const nextProgramId = selectedProgramId || safePrograms[0]?.id || "";
      if (nextProgramId) {
        setSelectedProgramId(nextProgramId);
        void loadProgramContext(nextProgramId);
      }
    } catch (e) {
      setCohorts([]);
      setError(e instanceof Error ? e.message : "Could not load cohorts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreateProgramCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId || !programCohortName.trim()) return;
    setProgramBusy(true);
    setProgramActionError("");
    try {
      await api.post(`/api/programs/${selectedProgramId}/cohorts`, {
        name: programCohortName.trim(),
      });
      setProgramCohortName("");
      await loadProgramContext(selectedProgramId);
      load();
    } catch (err) {
      setProgramActionError(err instanceof Error ? err.message : "Failed to create program cohort");
    } finally {
      setProgramBusy(false);
    }
  };

  const handleCreateProgramTeam = async (cohortId: string) => {
    const teamName = (teamDrafts[cohortId] ?? "").trim();
    if (!selectedProgramId || !teamName) return;
    setProgramBusy(true);
    setProgramActionError("");
    try {
      await api.post(`/api/programs/${selectedProgramId}/cohorts/${cohortId}/teams`, {
        name: teamName,
      });
      setTeamDrafts((prev) => ({ ...prev, [cohortId]: "" }));
      await loadProgramContext(selectedProgramId);
    } catch (err) {
      setProgramActionError(err instanceof Error ? err.message : "Failed to create team");
    } finally {
      setProgramBusy(false);
    }
  };

  const handleAddTeamMember = async (cohortId: string, teamId: string) => {
    const userId = memberDrafts[teamId];
    if (!selectedProgramId || !userId) return;
    setProgramBusy(true);
    setProgramActionError("");
    try {
      await api.post(`/api/programs/${selectedProgramId}/cohorts/${cohortId}/teams/${teamId}/members`, {
        userId,
      });
      setMemberDrafts((prev) => ({ ...prev, [teamId]: "" }));
      await loadProgramContext(selectedProgramId);
    } catch (err) {
      setProgramActionError(err instanceof Error ? err.message : "Failed to add student to team");
    } finally {
      setProgramBusy(false);
    }
  };

  const handleRemoveTeamMember = async (cohortId: string, teamId: string, userId: string) => {
    if (!selectedProgramId) return;
    setProgramBusy(true);
    setProgramActionError("");
    try {
      await api.delete(`/api/programs/${selectedProgramId}/cohorts/${cohortId}/teams/${teamId}/members/${userId}`);
      await loadProgramContext(selectedProgramId);
    } catch (err) {
      setProgramActionError(err instanceof Error ? err.message : "Failed to remove team member");
    } finally {
      setProgramBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFormError("");
    try {
      await api.post("/api/cohorts", { name: name.trim() });
      setName("");
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create cohort");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );

  const totalTeams = cohorts.reduce((s, c) => s + c._count.teams, 0);
  const totalMembers = cohorts.reduce((s, c) => s + c._count.members, 0);

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Teaching Workspace
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Cohorts
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Manage school cohorts and teams
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Teams</span>
            <span className="font-semibold text-text-primary">{error ? "—" : totalTeams}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Students</span>
            <span className="font-semibold text-text-primary">{error ? "—" : totalMembers}</span>
          </div>
          <Button onClick={() => setShowForm(!showForm)} className="gap-1.5">
            {showForm ? "Cancel" : (<><Icon path="M12 5v14M5 12h14" size={14} />New Cohort</>)}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
          {error}
        </div>
      )}

      {/* ── Create form ──────────────────────────────────────────────────── */}
      {showForm && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4">
            <h2 className="text-[14px] font-semibold text-text-primary leading-tight">Create cohort</h2>
            <p className="mt-0.5 text-[11px] text-text-muted">Cohorts organize students and teams within your programs.</p>
          </div>
          <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
            <form onSubmit={handleCreate} className="flex gap-3 items-end flex-wrap">
              <div className="flex-1 min-w-[200px]">
                <Input
                  label="Cohort name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 2026 Cohort"
                  error={formError}
                  required
                />
              </div>
              <Button type="submit" disabled={saving} className="min-w-[120px]">
                {saving ? "Creating…" : "Create"}
              </Button>
            </form>
          </div>
        </SectionCard>
      )}

      {/* ── Cohort table ─────────────────────────────────────────────────── */}
      {error ? null : cohorts.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-sky">
              <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={22} className="text-sky-600" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">No cohorts yet</p>
            <p className="text-[11px] text-text-muted max-w-[300px]">
              Create your first cohort to organize students and teams.
            </p>
            <Button size="sm" className="mt-2" onClick={() => setShowForm(true)}>Create Cohort</Button>
          </div>
        </SectionCard>
      ) : (
        <SectionCard>
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
                {cohorts.length} Cohort{cohorts.length !== 1 ? "s" : ""}
              </h2>
              <p className="mt-0.5 text-[11px] text-text-muted">
                {totalMembers} student{totalMembers !== 1 ? "s" : ""} across {totalTeams} team{totalTeams !== 1 ? "s" : ""}
              </p>
            </div>
            <Chip variant="brand">Cohorts</Chip>
          </div>
          <div className="border-t border-border-light">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-surface-50">
                    {[
                      { h: "Name", align: "text-left" },
                      { h: "Teams", align: "text-right" },
                      { h: "Members", align: "text-right" },
                      { h: "Created", align: "text-right" },
                      { h: "Actions", align: "text-right" },
                    ].map(({ h, align }) => (
                      <th key={h} className={cn("border-b border-border-light px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted", align)}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((c) => (
                    <tr key={c.id} className="border-b border-border-light last:border-0 hover:bg-surface-50 transition-colors duration-150">
                      <td className="px-4 py-3">
                        <Link to={`/teacher/cohorts/${c.id}`} className="text-[12px] font-semibold text-text-primary hover:text-brand-600 transition-colors">
                          {c.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{c._count.teams}</td>
                      <td className="px-4 py-3 text-[12px] text-text-secondary text-right tabular-nums">{c._count.members}</td>
                      <td className="px-4 py-3 text-[12px] text-text-muted text-right">{formatDate(c.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/teacher/cohorts/${c.id}`}>
                          <Button size="sm" variant="outline">View cohort</Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </SectionCard>
      )}
      {/* ── Program-Scoped Cohorts & Teams (Batch 3) ─────────────────────── */}
      {programs.length > 0 && (
        <SectionCard>
          <div className="px-5 pt-5 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-light">
            <div>
              <h2 className="text-[14px] font-semibold text-text-primary leading-tight">
                Program Cohorts &amp; Teams
              </h2>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Organize enrolled students into cohorts and teams within your authorized programs.
              </p>
            </div>
            <div className="w-full sm:w-72">
              <Select
                label="Authorized Program"
                value={selectedProgramId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedProgramId(nextId);
                  void loadProgramContext(nextId);
                }}
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.status})</option>
                ))}
              </Select>
            </div>
          </div>

          <div className="p-5 space-y-5">
            {reportRows.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {reportRows
                  .filter((r) => r.id === selectedProgramId)
                  .map((r) => (
                    <div key={r.id} className="md:col-span-2 lg:col-span-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="rounded-lg border border-border-light bg-surface-50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Enrolled</p>
                        <p className="mt-1 text-lg font-bold text-text-primary">{r.enrolledStudents}</p>
                      </div>
                      <div className="rounded-lg border border-border-light bg-surface-50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Ideas (Pending)</p>
                        <p className="mt-1 text-lg font-bold text-brand-600">{r.ideas.total} ({r.ideas.pending})</p>
                      </div>
                      <div className="rounded-lg border border-border-light bg-surface-50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Approved Ideas</p>
                        <p className="mt-1 text-lg font-bold text-success-600">{r.ideas.approved}</p>
                      </div>
                      <div className="rounded-lg border border-border-light bg-surface-50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Business Plans</p>
                        <p className="mt-1 text-lg font-bold text-text-primary">{r.businessPlans.total}</p>
                      </div>
                      <div className="rounded-lg border border-border-light bg-surface-50 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Cohorts / Teams</p>
                        <p className="mt-1 text-lg font-bold text-text-primary">{r.cohorts} / {r.teams}</p>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            <form onSubmit={(e) => void handleCreateProgramCohort(e)} className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <Input
                  label="New Program Cohort"
                  value={programCohortName}
                  onChange={(e) => setProgramCohortName(e.target.value)}
                  placeholder="e.g. Hardware Track — Fall Cohort"
                />
              </div>
              <Button type="submit" disabled={programBusy || !programCohortName.trim()}>
                Create Program Cohort
              </Button>
            </form>

            {programActionError && (
              <div className="rounded-lg bg-danger-50 border border-danger-200 px-3 py-2 text-xs text-danger-700">
                {programActionError}
              </div>
            )}

            {programCohorts.length === 0 ? (
              <p className="text-xs text-text-muted">
                No cohorts linked to this program yet. Create one above if you want to organize students into cohorts and teams.
              </p>
            ) : (
              <div className="space-y-4">
                {programCohorts.map((pc) => (
                  <div key={pc.id} className="rounded-xl border border-border-light p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-text-primary">{pc.name}</h3>
                        <p className="text-[11px] text-text-muted">
                          Program: {pc.program?.name ?? "—"} · {pc._count.teams} team{pc._count.teams !== 1 ? "s" : ""} · {pc._count.members} member{pc._count.members !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <Badge color="blue" variant="dot">Program Cohort</Badge>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[180px]">
                        <Input
                          label="Add Team to Cohort"
                          value={teamDrafts[pc.id] ?? ""}
                          onChange={(e) => setTeamDrafts((prev) => ({ ...prev, [pc.id]: e.target.value }))}
                          placeholder="e.g. Team Solar"
                        />
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={programBusy || !(teamDrafts[pc.id] ?? "").trim()}
                        onClick={() => void handleCreateProgramTeam(pc.id)}
                      >
                        Add Team
                      </Button>
                    </div>

                    {pc.teams.length > 0 && (
                      <div className="grid gap-3 md:grid-cols-2">
                        {pc.teams.map((team) => {
                          const assignedIds = new Set(pc.teams.flatMap((t) => t.members.map((m) => m.userId)));
                          const availableStudents = programEnrollments.filter((e) => !assignedIds.has(e.student.id));
                          return (
                            <div key={team.id} className="rounded-lg border border-border-light bg-surface-50 p-3 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-semibold text-text-primary">{team.name}</p>
                                <span className="text-[11px] text-text-muted">{team._count.members} member{team._count.members !== 1 ? "s" : ""}</span>
                              </div>

                              {team.members.length === 0 ? (
                                <p className="text-[11px] text-text-muted">No members assigned yet.</p>
                              ) : (
                                <ul className="space-y-1">
                                  {team.members.map((m) => (
                                    <li key={m.id} className="flex items-center justify-between text-xs bg-surface rounded px-2 py-1 border border-border-light">
                                      <span>{m.user.name} (@{m.user.username})</span>
                                      <button
                                        type="button"
                                        className="text-[11px] text-danger-600 hover:underline"
                                        disabled={programBusy}
                                        onClick={() => void handleRemoveTeamMember(pc.id, team.id, m.userId)}
                                      >
                                        Remove
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {availableStudents.length > 0 && (
                                <div className="flex gap-2 pt-1">
                                  <Select
                                    value={memberDrafts[team.id] ?? ""}
                                    onChange={(e) => setMemberDrafts((prev) => ({ ...prev, [team.id]: e.target.value }))}
                                    className="flex-1"
                                  >
                                    <option value="">Add enrolled student…</option>
                                    {availableStudents.map((e) => (
                                      <option key={e.student.id} value={e.student.id}>
                                        {e.student.name} (@{e.student.username})
                                      </option>
                                    ))}
                                  </Select>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={programBusy || !memberDrafts[team.id]}
                                    onClick={() => void handleAddTeamMember(pc.id, team.id)}
                                  >
                                    Add
                                  </Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
