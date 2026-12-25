import { useEffect, useState } from "react";
import { parseRosterCsv } from "@biznovia/shared";
import { api } from "../../lib/api.ts";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Spinner,
} from "../../components/ui.tsx";

interface RosterStudent {
  id: string;
  studentCode: string;
  fullName: string;
  classGrade: string;
  section: string | null;
  email: string | null;
  status: "ACTIVE" | "INACTIVE";
  accountActivated: boolean;
  account: { id: string; username: string; email: string; name: string; status: string } | null;
}

interface ImportIssue {
  rowNumber: number;
  studentCode?: string;
  message: string;
}

interface ImportSummary {
  createdCount: number;
  rejectedCount: number;
  duplicateCount: number;
  rejected: ImportIssue[];
  duplicates: ImportIssue[];
}

export default function AdminStudents() {
  const [students, setStudents] = useState<RosterStudent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [activation, setActivation] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<RosterStudent | null>(null);

  const [studentCode, setStudentCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [classGrade, setClassGrade] = useState("");
  const [section, setSection] = useState("");
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);

  const load = (nextQuery = query, nextActivation = activation, nextStatus = status) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextActivation) params.set("activation", nextActivation);
    if (nextStatus) params.set("status", nextStatus);
    const suffix = params.size ? `?${params.toString()}` : "";
    setLoading(true);
    api
      .get<{ students: RosterStudent[]; total: number }>(`/api/admin/students${suffix}`)
      .then((data) => {
        setStudents(data.students);
        setTotal(data.total);
        setError("");
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    api
      .get<{ students: RosterStudent[]; total: number }>(`/api/admin/students${params.size ? `?${params.toString()}` : ""}`)
      .then((data) => {
        if (!active) return;
        setStudents(data.students);
        setTotal(data.total);
        setError("");
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const createStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const created = await api.post<RosterStudent>("/api/admin/students", {
        studentCode,
        fullName,
        classGrade,
        section: section.trim() || undefined,
        email: email.trim() || undefined,
      });
      setStudentCode("");
      setFullName("");
      setClassGrade("");
      setSection("");
      setEmail("");
      setSelected(created);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not add the student");
    } finally {
      setSaving(false);
    }
  };

  const downloadTemplate = async () => {
    setImportError("");
    try {
      const data = await api.get<{ csv: string }>("/api/admin/students/template");
      const blob = new Blob([data.csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "student-roster-template.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Could not download the template");
    }
  };

  const importCsv = async (file: File) => {
    setImporting(true);
    setImportError("");
    setImportSummary(null);
    try {
      const csv = await file.text();
      const parsed = parseRosterCsv(csv);
      if (parsed.rows.length === 0) {
        setImportSummary({
          createdCount: 0,
          rejectedCount: parsed.rejected.length,
          duplicateCount: parsed.duplicates.length,
          rejected: parsed.rejected,
          duplicates: parsed.duplicates,
        });
        return;
      }
      const summary = await api.post<ImportSummary>("/api/admin/students/import", { csv });
      setImportSummary(summary);
      load();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const setRecordStatus = async (student: RosterStudent, next: "ACTIVE" | "INACTIVE") => {
    if (next === "INACTIVE" && !window.confirm(`Mark ${student.fullName} as inactive?`)) return;
    setError("");
    try {
      const updated = await api.patch<RosterStudent>(`/api/admin/students/${student.id}`, { status: next });
      setSelected(updated);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the student");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="School Management"
        title="Student roster"
        description="Institutional student records must exist before a student can activate an account."
      />
      {error && <ErrorBanner message={error} />}

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold text-text-primary">Add a student</h2>
            <form className="mt-4 space-y-3" onSubmit={createStudent}>
              <Input id="student-code" label="Student ID" value={studentCode} onChange={(e) => setStudentCode(e.target.value)} required />
              <Input id="student-name" label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              <Input id="student-grade" label="Class / grade" value={classGrade} onChange={(e) => setClassGrade(e.target.value)} required />
              <Input id="student-section" label="Section" value={section} onChange={(e) => setSection(e.target.value)} />
              <Input id="student-email" label="Personal email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} helper="Optional. Not required for account activation." />
              {formError && <ErrorBanner message={formError} />}
              <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add student"}</Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-text-primary">Import CSV</h2>
            <p className="mt-1 text-xs text-text-muted">Required columns: student ID, full name, and class/grade. Invalid rows are reported and are not imported.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>Download template</Button>
              <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-border-medium px-3 text-xs font-medium text-text-secondary">
                {importing ? "Importing…" : "Choose CSV"}
                <input
                  className="sr-only"
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Student roster CSV"
                  disabled={importing}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void importCsv(file);
                  }}
                />
              </label>
            </div>
            {importError && <div className="mt-3"><ErrorBanner message={importError} /></div>}
            {importSummary && (
              <div className="mt-3 space-y-2 text-xs" aria-live="polite">
                <p className="font-medium text-text-primary">
                  {importSummary.createdCount} added, {importSummary.rejectedCount} rejected, {importSummary.duplicateCount} duplicates
                </p>
                {[...importSummary.rejected, ...importSummary.duplicates].map((issue) => (
                  <p key={`${issue.rowNumber}-${issue.message}`} className="text-danger-600">
                    Row {issue.rowNumber}{issue.studentCode ? ` (${issue.studentCode})` : ""}: {issue.message}
                  </p>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="min-w-0">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex-1">
              <Input id="roster-search" label="Search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, student ID, or class" />
            </div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
              Activation
              <select aria-label="Activation" className="mt-1.5 block h-10 rounded-lg border border-border-medium bg-surface px-3 text-sm normal-case tracking-normal" value={activation} onChange={(e) => setActivation(e.target.value)}>
                <option value="">All</option>
                <option value="pending">Not activated</option>
                <option value="activated">Activated</option>
              </select>
            </label>
            <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
              Status
              <select aria-label="Record status" className="mt-1.5 block h-10 rounded-lg border border-border-medium bg-surface px-3 text-sm normal-case tracking-normal" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>
            <Button type="button" variant="secondary" onClick={() => load()}>Apply</Button>
          </div>

          {loading ? <Spinner className="my-10" /> : students.length === 0 ? (
            <EmptyState title="No student records" description="Add a student or import a CSV roster for this institution." />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <p className="mb-2 text-xs text-text-muted">{total} record{total === 1 ? "" : "s"}</p>
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border-light text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="py-2 pr-3 font-medium">Student</th>
                    <th className="py-2 pr-3 font-medium">ID</th>
                    <th className="py-2 pr-3 font-medium">Class</th>
                    <th className="py-2 pr-3 font-medium">Account</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.id} className="border-b border-border-light">
                      <td className="py-3 pr-3">
                        <button type="button" className="font-medium text-text-primary hover:underline" onClick={() => setSelected(student)}>
                          {student.fullName}
                        </button>
                      </td>
                      <td className="py-3 pr-3">{student.studentCode}</td>
                      <td className="py-3 pr-3">{student.classGrade}{student.section ? ` ${student.section}` : ""}</td>
                      <td className="py-3 pr-3">
                        <Badge color={student.accountActivated ? "green" : "yellow"}>
                          {student.accountActivated ? "Activated" : "Not activated"}
                        </Badge>
                      </td>
                      <td className="py-3">{student.status === "ACTIVE" ? "Active" : "Inactive"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selected && (
            <div className="mt-5 rounded-lg border border-border-light p-4">
              <h3 className="text-sm font-semibold text-text-primary">{selected.fullName}</h3>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-text-muted">Student ID</dt><dd>{selected.studentCode}</dd></div>
                <div><dt className="text-text-muted">Class</dt><dd>{selected.classGrade}{selected.section ? ` / ${selected.section}` : ""}</dd></div>
                <div><dt className="text-text-muted">Roster email</dt><dd>{selected.email ?? "Not collected"}</dd></div>
                <div><dt className="text-text-muted">Account</dt><dd>{selected.account ? `${selected.account.name} (${selected.account.email})` : "Not activated"}</dd></div>
              </dl>
              <div className="mt-4">
                {selected.status === "ACTIVE" ? (
                  <Button type="button" variant="danger" size="sm" onClick={() => void setRecordStatus(selected, "INACTIVE")}>Mark inactive</Button>
                ) : (
                  <Button type="button" variant="secondary" size="sm" onClick={() => void setRecordStatus(selected, "ACTIVE")}>Mark active</Button>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
