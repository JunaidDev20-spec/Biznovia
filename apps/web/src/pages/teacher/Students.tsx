import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, PageHeader, Spinner } from "../../components/ui.tsx";

interface RosterStudent {
  id: string;
  studentCode: string;
  fullName: string;
  classGrade: string;
  section: string | null;
  accountActivated: boolean;
}

interface Program { id: string; name: string; status: string }
interface Cohort { id: string; name: string }
interface Team { id: string; name: string }
interface Authorization {
  id: string;
  status: "PENDING" | "REDEEMED" | "EXPIRED" | "REVOKED";
  expiresAt: string;
  redeemedAt: string | null;
  program: { id: string; name: string };
  cohort: { id: string; name: string };
  team: { id: string; name: string } | null;
  student: RosterStudent | null;
}

export default function TeacherStudents() {
  const [students, setStudents] = useState<RosterStudent[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [authorizations, setAuthorizations] = useState<Authorization[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [activation, setActivation] = useState("");
  const [programId, setProgramId] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [expiryHours, setExpiryHours] = useState(168);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [generatedLinks, setGeneratedLinks] = useState<Record<string, string>>({});

  const load = async (nextQuery = query, nextActivation = activation) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (nextQuery.trim()) params.set("q", nextQuery.trim());
      if (nextActivation) params.set("activation", nextActivation);
      const suffix = params.size ? `?${params.toString()}` : "";
      const [roster, assignedPrograms, institutionCohorts, invitations] = await Promise.all([
        api.get<RosterStudent[]>(`/api/teacher/roster${suffix}`),
        api.get<Program[]>("/api/programs"),
        api.get<Cohort[]>("/api/cohorts"),
        api.get<Authorization[]>("/api/teacher/student-authorizations"),
      ]);
      setStudents(roster);
      setPrograms(assignedPrograms.filter((program) => program.status === "ACTIVE"));
      setCohorts(institutionCohorts);
      setAuthorizations(invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load student management");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<RosterStudent[]>("/api/teacher/roster"),
      api.get<Program[]>("/api/programs"),
      api.get<Cohort[]>("/api/cohorts"),
      api.get<Authorization[]>("/api/teacher/student-authorizations"),
    ])
      .then(([roster, assignedPrograms, institutionCohorts, invitations]) => {
        if (!active) return;
        setStudents(roster);
        setPrograms(assignedPrograms.filter((program) => program.status === "ACTIVE"));
        setCohorts(institutionCohorts);
        setAuthorizations(invitations);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load student management");
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!cohortId) return;
    let active = true;
    api.get<Team[]>(`/api/cohorts/${cohortId}/teams`)
      .then((data) => { if (active) setTeams(data); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [cohortId]);

  const toggleStudent = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const authorize = async () => {
    if (!programId || !cohortId || selected.size === 0) {
      setError("Select at least one student, a program, and a cohort.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post<{ invitations: Array<{ invitation: Authorization; registrationPath: string; student: RosterStudent }> }>(
        "/api/teacher/student-authorizations",
        {
          institutionStudentIds: [...selected],
          programId,
          cohortId,
          teamId: teamId || undefined,
          expiresInHours: expiryHours,
        },
      );
      const links: Record<string, string> = {};
      for (const item of result.invitations) {
        const path = item.registrationPath;
        links[item.student.id] = `${window.location.origin}${path}`;
      }
      setGeneratedLinks(links);
      setNotice(`${result.invitations.length} individual registration invitation${result.invitations.length === 1 ? "" : "s"} generated.`);
      setSelected(new Set());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate invitations");
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (studentId: string) => {
    const link = generatedLinks[studentId];
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setNotice("Registration link copied.");
  };

  const revoke = async (id: string) => {
    if (!window.confirm("Revoke this student invitation?")) return;
    try {
      await api.post<Authorization>(`/api/teacher/student-authorizations/${id}/revoke`);
      await load();
      setNotice("Invitation revoked.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke invitation");
    }
  };

  const resend = async (id: string) => {
    if (!window.confirm("Resend this invitation and replace the previous link?")) return;
    try {
      const result = await api.post<{ invitation: Authorization; registrationPath: string }>(
        `/api/teacher/student-authorizations/${id}/resend`,
        { expiresInHours: expiryHours },
      );
      const studentId = result.invitation.student?.id;
      if (studentId) {
        setGeneratedLinks((current) => ({
          ...current,
          [studentId]: `${window.location.origin}${result.registrationPath}`,
        }));
      }
      await load();
      setNotice("A new registration link was generated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend invitation");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader breadcrumb="Teaching Workspace" title="Student authorization" description="Authorize institution roster students for your assigned programs." />
      {error && <ErrorBanner message={error} />}
      {notice && <div className="rounded-lg border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700" role="status">{notice}</div>}

      <Card>
        <div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_220px_220px_220px_140px]">
          <Input id="teacher-student-search" label="Search roster" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or student ID" />
          <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Activation
            <select aria-label="Activation" className="mt-1.5 block h-10 w-full rounded-lg border border-border-medium bg-surface px-3 text-sm" value={activation} onChange={(event) => setActivation(event.target.value)}>
              <option value="">All</option><option value="pending">Not activated</option><option value="activated">Activated</option>
            </select>
          </label>
          <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Program
            <select aria-label="Program" className="mt-1.5 block h-10 w-full rounded-lg border border-border-medium bg-surface px-3 text-sm" value={programId} onChange={(event) => setProgramId(event.target.value)}>
              <option value="">Select program</option>{programs.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
            </select>
          </label>
          <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Cohort
            <select
              aria-label="Cohort"
              className="mt-1.5 block h-10 w-full rounded-lg border border-border-medium bg-surface px-3 text-sm"
              value={cohortId}
              onChange={(event) => {
                setCohortId(event.target.value);
                setTeamId("");
                setTeams([]);
              }}
            >
              <option value="">Select cohort</option>{cohorts.map((cohort) => <option key={cohort.id} value={cohort.id}>{cohort.name}</option>)}
            </select>
          </label>
          <Button type="button" onClick={() => void load()} className="mt-5">Apply</Button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Team (optional)
            <select aria-label="Team" className="mt-1.5 block h-10 w-full rounded-lg border border-border-medium bg-surface px-3 text-sm" value={teamId} onChange={(event) => setTeamId(event.target.value)} disabled={!cohortId}>
              <option value="">No team</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </label>
          <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            Expiry (hours)
            <Input id="expiry-hours" type="number" min={1} max={720} value={expiryHours} onChange={(event) => setExpiryHours(Number(event.target.value))} />
          </label>
          <div className="flex items-end">
            <Button type="button" disabled={saving || selected.size === 0} onClick={() => void authorize()}>
              {saving ? "Generating…" : `Generate ${selected.size || ""} invitation${selected.size === 1 ? "" : "s"}`}
            </Button>
          </div>
        </div>
      </Card>

      {loading ? <Spinner className="my-10" /> : students.length === 0 ? (
        <Card><EmptyState title="No eligible student records" description="Institution roster records may be filtered or already activated." /></Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead><tr className="border-b border-border-light text-[11px] uppercase tracking-wider text-text-muted"><th className="py-2 pr-3">Select</th><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Class</th><th className="py-2">Activation</th></tr></thead>
              <tbody>{students.map((student) => (
                <tr key={student.id} className="border-b border-border-light">
                  <td className="py-3 pr-3"><input aria-label={`Select ${student.fullName}`} type="checkbox" checked={selected.has(student.id)} disabled={student.accountActivated} onChange={() => toggleStudent(student.id)} /></td>
                  <td className="py-3 pr-3 font-medium">{student.fullName}</td><td className="py-3 pr-3">{student.studentCode}</td><td className="py-3 pr-3">{student.classGrade}{student.section ? ` / ${student.section}` : ""}</td>
                  <td className="py-3"><Badge color={student.accountActivated ? "green" : "yellow"}>{student.accountActivated ? "Activated" : "Pending"}</Badge></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <h2 className="text-sm font-semibold text-text-primary">Registration progress</h2>
        {authorizations.length === 0 ? <div className="mt-3"><EmptyState title="No invitations" description="Generate invitations for eligible roster students." /></div> : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead><tr className="border-b border-border-light text-[11px] uppercase tracking-wider text-text-muted"><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Program</th><th className="py-2 pr-3">Cohort / team</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Expires</th><th className="py-2">Actions</th></tr></thead>
              <tbody>{authorizations.map((item) => (
                <tr key={item.id} className="border-b border-border-light">
                  <td className="py-3 pr-3">{item.student ? <><span className="font-medium">{item.student.fullName}</span><br /><span className="text-xs text-text-muted">{item.student.studentCode}</span></> : "Unknown record"}</td>
                  <td className="py-3 pr-3">{item.program.name}</td><td className="py-3 pr-3">{item.cohort.name}{item.team ? ` / ${item.team.name}` : ""}</td>
                  <td className="py-3 pr-3"><Badge color={item.status === "REDEEMED" ? "green" : item.status === "PENDING" ? "blue" : "yellow"}>{item.status}</Badge></td>
                  <td className="py-3 pr-3">{new Date(item.expiresAt).toLocaleString()}</td>
                  <td className="py-3">
                    {generatedLinks[item.student?.id ?? ""] && <Button type="button" variant="outline" size="sm" className="mr-2" onClick={() => void copyLink(item.student!.id)}>Copy link</Button>}
                    {(item.status === "PENDING" || item.status === "EXPIRED") && <Button type="button" variant="danger" size="sm" onClick={() => void revoke(item.id)}>Revoke</Button>}
                    {(item.status === "PENDING" || item.status === "EXPIRED" || item.status === "REVOKED") && <Button type="button" variant="outline" size="sm" className="ml-2" onClick={() => void resend(item.id)}>Resend</Button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
