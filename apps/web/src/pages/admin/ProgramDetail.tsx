import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  PageHeader, Card, CardHeader, Button, Input, Textarea, Select, Spinner, ErrorBanner, EmptyState, Section, Badge,
} from "../../components/ui.tsx";

interface Program {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  description: string | null;
  objectives?: string | null;
  eligibility?: string | null;
  participationRules: string | null;
  schoolPolicy: string | null;
  requireGuardianConsent: boolean;
  academicYear: { id: string; name: string };
}
interface Person { id: string; name: string; username: string }
interface Assignment { id: string; teacher: Person }
interface Enrollment { id: string; status: string; student: Person; enrolledAt: string; withdrawnAt: string | null }

export default function ProgramDetail() {
  const { id = "" } = useParams();
  const [program, setProgram] = useState<Program | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [teachers, setTeachers] = useState<Person[]>([]);
  const [students, setStudents] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [editingProgram, setEditingProgram] = useState(false);
  const [programName, setProgramName] = useState("");
  const [programDescription, setProgramDescription] = useState("");
  const [programObjectives, setProgramObjectives] = useState("");
  const [programEligibility, setProgramEligibility] = useState("");
  const [programStartDate, setProgramStartDate] = useState("");
  const [programEndDate, setProgramEndDate] = useState("");
  const [participationRules, setParticipationRules] = useState("");
  const [schoolPolicy, setSchoolPolicy] = useState("");
  const [requireGuardianConsent, setRequireGuardianConsent] = useState(true);
  const [savingProgram, setSavingProgram] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    Promise.all([
      api.get<Program>(`/api/admin/programs/${id}`),
      api.get<Assignment[]>(`/api/admin/programs/${id}/assignments`),
      api.get<Enrollment[]>(`/api/admin/programs/${id}/enrollments`),
      api.get<Person[]>(`/api/admin/programs/${id}/teachers`),
      api.get<Person[]>(`/api/admin/programs/${id}/students`),
    ])
      .then(([p, a, e, t, s]) => {
        setProgram(p); setAssignments(a); setEnrollments(e); setTeachers(t); setStudents(s);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const assign = async () => {
    if (!teacherId) return;
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/assignments`, { teacherId });
      setTeacherId(""); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to assign teacher"); }
  };

  const remove = async (teacherId: string) => {
    setError("");
    try {
      await api.delete(`/api/admin/programs/${id}/assignments/${teacherId}`);
      load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to remove assignment"); }
  };

  const enroll = async () => {
    if (!studentId) return;
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/enrollments`, { studentId });
      setStudentId(""); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to enroll student"); }
  };

  const withdraw = async (enrollmentId: string) => {
    setError("");
    try {
      await api.post(`/api/admin/programs/${id}/enrollments/${enrollmentId}/withdraw`);
      load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to withdraw enrollment"); }
  };

  const beginProgramEdit = () => {
    if (!program) return;
    setProgramName(program.name);
    setProgramDescription(program.description ?? "");
    setProgramObjectives(program.objectives ?? "");
    setProgramEligibility(program.eligibility ?? "");
    setProgramStartDate(new Date(program.startDate).toISOString().slice(0, 10));
    setProgramEndDate(new Date(program.endDate).toISOString().slice(0, 10));
    setParticipationRules(program.participationRules ?? "");
    setSchoolPolicy(program.schoolPolicy ?? "");
    setRequireGuardianConsent(program.requireGuardianConsent);
    setEditingProgram(true);
    setError("");
  };

  const saveProgram = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!program) return;
    const startDate = new Date(`${programStartDate}T00:00:00.000Z`);
    const endDate = new Date(`${programEndDate}T00:00:00.000Z`);
    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate < startDate) {
      setError("Enter a valid program date range; the end date must be on or after the start date.");
      return;
    }

    setSavingProgram(true);
    setError("");
    try {
      await api.patch(`/api/admin/programs/${id}`, {
        name: programName.trim(),
        description: programDescription.trim(),
        objectives: programObjectives.trim(),
        eligibility: programEligibility.trim(),
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        participationRules: participationRules.trim(),
        schoolPolicy: schoolPolicy.trim(),
        requireGuardianConsent,
      });
      setEditingProgram(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update program");
    } finally {
      setSavingProgram(false);
    }
  };

  if (loading) return <Spinner className="mt-20" size="lg" />;
  if (!program) return <ErrorBanner message={error || "Program not found"} />;

  const activeEnrollments = enrollments.filter((e) => e.status === "ACTIVE");
  const statusColor = program.status === "ACTIVE" ? "green" : program.status === "DRAFT" ? "yellow" : "slate";

  return (
    <div className="space-y-6">
      <PageHeader
        title={program.name}
        description={`${program.academicYear.name} · ${formatDate(program.startDate)} – ${formatDate(program.endDate)}`}
        action={<Link to="/admin/programs"><Button variant="outline">Back to programs</Button></Link>}
      />
      {error && <ErrorBanner message={error} className="mb-6" />}

      <div className="flex items-center gap-3 mb-4">
        <Badge color={statusColor as "green" | "yellow" | "slate"} variant="dot">{program.status}</Badge>
        <span className="text-sm text-text-muted">Guardian consent: {program.requireGuardianConsent ? "Required" : "Not required"}</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Section title="Teacher assignments" description="Overseeing educators for this program." className="lg:col-span-4">
          <Card>
            <CardHeader title={assignments.length ? `${assignments.length} assigned` : "No teachers assigned"} />
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="flex-1">
                  <option value="">Select teacher</option>
                  {teachers.filter((t) => !assignments.some((a) => a.teacher.id === t.id)).map((t) => <option key={t.id} value={t.id}>{t.name} (@{t.username})</option>)}
                </Select>
                <Button onClick={() => void assign()} disabled={!teacherId}>Assign</Button>
              </div>
              {assignments.length === 0 ? (
                <EmptyState title="No teachers assigned" description="Assign teachers to oversee this program." size="compact" />
              ) : (
                <ul className="divide-y divide-border-light">
                  {assignments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-text-primary">{a.teacher.name}</span>
                        <span className="text-[11px] text-text-muted">@{a.teacher.username}</span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void remove(a.teacher.id)}>Remove</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Section>

        <Section title="Student enrollment" description="Enrolled learners in this program." className="lg:col-span-4">
          <Card>
            <CardHeader title={activeEnrollments.length ? `${activeEnrollments.length} enrolled` : "No active enrollments"} />
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <Select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="flex-1">
                  <option value="">Select student</option>
                  {students.filter((s) => !enrollments.some((e) => e.student.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name} (@{s.username})</option>)}
                </Select>
                <Button onClick={() => void enroll()} disabled={!studentId}>Enroll</Button>
              </div>
              {activeEnrollments.length === 0 ? (
                <EmptyState title="No active enrollments" description="Enrolled students can create business plans and register businesses." size="compact" />
              ) : (
                <ul className="divide-y divide-border-light">
                  {activeEnrollments.map((e) => (
                    <li key={e.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-text-primary">{e.student.name}</span>
                        <span className="text-[11px] text-text-muted">@{e.student.username} · Enrolled {formatDate(e.enrolledAt)}</span>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void withdraw(e.id)}>Withdraw</Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Section>

        <Section title="Student authorizations" description="Invitations must be issued by an assigned teacher for a roster student." className="lg:col-span-4">
          <Card>
            <div className="p-4">
              <p className="text-sm text-text-secondary">
                Use the teacher student roster to select an eligible student and issue a single-use invitation.
              </p>
            </div>
          </Card>
        </Section>

        <Section title="Program settings" description="Configuration details." className="lg:col-span-12">
          <Card>
            <CardHeader
              title="Configuration"
              action={!editingProgram && program.status !== "ARCHIVED" && <Button size="sm" variant="outline" onClick={beginProgramEdit}>Edit settings</Button>}
            />
            {editingProgram ? (
              <form className="space-y-4 p-4" onSubmit={(event) => void saveProgram(event)}>
                <Input label="Program name" value={programName} onChange={(event) => setProgramName(event.target.value)} required />
                <Textarea label="Description" value={programDescription} onChange={(event) => setProgramDescription(event.target.value)} rows={2} />
                <Textarea label="Objectives" value={programObjectives} onChange={(event) => setProgramObjectives(event.target.value)} rows={2} />
                <Textarea label="Eligibility" value={programEligibility} onChange={(event) => setProgramEligibility(event.target.value)} rows={2} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Start date" type="date" value={programStartDate} onChange={(event) => setProgramStartDate(event.target.value)} required />
                  <Input label="End date" type="date" value={programEndDate} onChange={(event) => setProgramEndDate(event.target.value)} required />
                </div>
                <Textarea label="Participation rules" value={participationRules} onChange={(event) => setParticipationRules(event.target.value)} rows={2} />
                <Textarea label="School policy" value={schoolPolicy} onChange={(event) => setSchoolPolicy(event.target.value)} rows={2} />
                <label className="flex items-center gap-2 text-sm text-text-secondary">
                  <input type="checkbox" checked={requireGuardianConsent} onChange={(event) => setRequireGuardianConsent(event.target.checked)} />
                  Require verified guardian consent before submission
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={savingProgram}>{savingProgram ? "Saving…" : "Save settings"}</Button>
                  <Button type="button" variant="outline" disabled={savingProgram} onClick={() => setEditingProgram(false)}>Cancel</Button>
                </div>
              </form>
            ) : (
              <div className="grid gap-4 p-4 text-sm md:grid-cols-2">
                <div className="col-span-2">
                  <p className="text-text-muted">Description</p>
                  <p className="mt-1 text-text-primary">{program.description || "—"}</p>
                </div>
                <div>
                  <p className="text-text-muted">Objectives</p>
                  <p className="mt-1 text-text-primary">{program.objectives || "—"}</p>
                </div>
                <div>
                  <p className="text-text-muted">Eligibility</p>
                  <p className="mt-1 text-text-primary">{program.eligibility || "—"}</p>
                </div>
                <div>
                  <p className="text-text-muted">Guardian consent</p>
                  <p className="mt-1 text-text-primary">{program.requireGuardianConsent ? "Required" : "Not required"}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-text-muted">Participation rules</p>
                  <p className="mt-1 text-text-primary">{program.participationRules || "—"}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-text-muted">School policy</p>
                  <p className="mt-1 text-text-primary">{program.schoolPolicy || "—"}</p>
                </div>
              </div>
            )}
          </Card>
        </Section>
      </div>
    </div>
  );
}
