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
  email?: string | null;
  status: "ACTIVE" | "INACTIVE";
  accountActivated: boolean;
  hasEmail?: boolean;
  credentialEmailStatus?: "PENDING" | "SENT" | "FAILED" | null;
  credentialEmailFailureReason?: string | null;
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

interface ProvisioningResultItem {
  studentId: string;
  accountCreated: boolean;
  emailStatus: "SENT" | "FAILED" | "PENDING" | "NOT_ATTEMPTED";
  failureReason?: string;
  message: string;
}

function hasValidEmail(student: RosterStudent): boolean {
  if (student.email !== undefined) {
    return Boolean(student.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.email.trim()));
  }
  return Boolean(student.hasEmail);
}

export default function TeacherStudents() {
  const [students, setStudents] = useState<RosterStudent[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [activation, setActivation] = useState("");
  const [loading, setLoading] = useState(true);
  const [provisioning, setProvisioning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeFailed, setNoticeFailed] = useState(false);
  const [provisioningResults, setProvisioningResults] = useState<ProvisioningResultItem[]>([]);

  // Add student form
  const [studentCode, setStudentCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [classGrade, setClassGrade] = useState("");
  const [section, setSection] = useState("");
  const [email, setEmail] = useState("");
  const [savingStudent, setSavingStudent] = useState(false);
  const [formError, setFormError] = useState("");

  // CSV import
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // Edit student
  const [editingStudent, setEditingStudent] = useState<RosterStudent | null>(null);
  const [editStudentCode, setEditStudentCode] = useState("");
  const [editFullName, setEditFullName] = useState("");
  const [editClassGrade, setEditClassGrade] = useState("");
  const [editSection, setEditSection] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const load = async (nextQuery = query, nextActivation = activation) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (nextQuery.trim()) params.set("q", nextQuery.trim());
      if (nextActivation) params.set("activation", nextActivation);
      const suffix = params.size ? `?${params.toString()}` : "";
      const roster = await api.get<RosterStudent[]>(`/api/teacher/roster${suffix}`);
      setStudents(roster);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load student roster");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .get<RosterStudent[]>("/api/teacher/roster")
      .then((roster) => {
        if (!active) return;
        setStudents(roster);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load student roster");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleStudent = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingStudent(true);
    setFormError("");
    try {
      await api.post("/api/teacher/roster", {
        studentCode: studentCode.trim(),
        fullName: fullName.trim(),
        classGrade: classGrade.trim(),
        section: section.trim() || undefined,
        email: email.trim(),
      });
      setStudentCode("");
      setFullName("");
      setClassGrade("");
      setSection("");
      setEmail("");
      setNotice("Student added to roster. Select the student and click 'Create Accounts & Send Credentials' when ready.");
      setNoticeFailed(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not add student");
    } finally {
      setSavingStudent(false);
    }
  };

  const downloadTemplate = async () => {
    setImportError("");
    try {
      const data = await api.get<{ csv: string }>("/api/teacher/roster/template");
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
      const summary = await api.post<ImportSummary>("/api/teacher/roster/import", { csv });
      setImportSummary(summary);
      await load();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const beginEdit = (student: RosterStudent) => {
    setEditingStudent(student);
    setEditStudentCode(student.studentCode);
    setEditFullName(student.fullName);
    setEditClassGrade(student.classGrade);
    setEditSection(student.section ?? "");
    setEditEmail(student.email ?? "");
    setEditError("");
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    setEditError("");
    try {
      await api.patch(`/api/teacher/roster/${editingStudent.id}`, {
        studentCode: editStudentCode.trim(),
        fullName: editFullName.trim(),
        classGrade: editClassGrade.trim(),
        section: editSection.trim() || null,
        email: editEmail.trim() || null,
      });
      setEditingStudent(null);
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not update student");
    } finally {
      setSavingEdit(false);
    }
  };

  const provisionSelected = async () => {
    if (selected.size === 0) {
      setError("Select at least one eligible student.");
      return;
    }
    setProvisioning(true);
    setError("");
    setNotice("");
    setNoticeFailed(false);
    setProvisioningResults([]);
    try {
      const result = await api.post<{
        createdCount: number;
        emailSentCount: number;
        emailFailedCount: number;
        provisioningFailedCount: number;
        results: ProvisioningResultItem[];
      }>("/api/teacher/students/provision", {
        institutionStudentIds: [...selected],
      });
      setProvisioningResults(result.results);
      setNotice(
        `${result.createdCount} account${result.createdCount === 1 ? "" : "s"} created; ` +
        `${result.emailSentCount} accepted by SMTP; ` +
        `${result.emailFailedCount} email deliver${result.emailFailedCount === 1 ? "y" : "ies"} failed; ` +
        `${result.provisioningFailedCount} provisioning failure${result.provisioningFailedCount === 1 ? "" : "s"}.`,
      );
      setNoticeFailed(result.emailFailedCount > 0 || result.provisioningFailedCount > 0);
      setSelected(new Set());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not provision selected students");
    } finally {
      setProvisioning(false);
    }
  };

  const reissueCredentials = async (studentId: string) => {
    setError("");
    setNotice("");
    setNoticeFailed(false);
    try {
      const result = await api.post<{
        status: "SENT" | "FAILED";
        deliveryState?: "ACCEPTED" | "FAILED";
        failureReason?: string;
        message: string;
      }>(`/api/teacher/students/${studentId}/credential-email/reissue`);
      setNotice(result.message);
      setNoticeFailed(result.status === "FAILED");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reissue credential email");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="Teaching Workspace"
        title="Student Roster"
        description="Manage your institution's student roster, create Student-ID login accounts, and automatically send temporary credentials via Gmail."
      />
      {error && <ErrorBanner message={error} />}
      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            noticeFailed
              ? "border-danger-200 bg-danger-50 text-danger-700"
              : "border-success-200 bg-success-50 text-success-700"
          }`}
          role="status"
        >
          {notice}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold text-text-primary">Add a student</h2>
            <form className="mt-4 space-y-3" onSubmit={(e) => void createStudent(e)}>
              <Input id="student-code" label="Student ID" value={studentCode} onChange={(e) => setStudentCode(e.target.value)} required />
              <Input id="student-name" label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              <Input id="student-grade" label="Class / grade" value={classGrade} onChange={(e) => setClassGrade(e.target.value)} required />
              <Input id="student-section" label="Section" value={section} onChange={(e) => setSection(e.target.value)} />
              <Input id="student-email" label="Registered Gmail / Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} helper="Required before an account can be provisioned." required />
              {formError && <ErrorBanner message={formError} />}
              <Button type="submit" disabled={savingStudent}>{savingStudent ? "Adding…" : "Add student"}</Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-text-primary">Import CSV</h2>
            <p className="mt-1 text-xs text-text-muted">Required columns: student ID, full name, class/grade, and a valid email address.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void downloadTemplate()}>Download template</Button>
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
              <div className="mt-3 space-y-1 text-xs" aria-live="polite">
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

        <div className="space-y-4 min-w-0">
          <Card>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="flex-1">
                <Input id="teacher-student-search" label="Search roster" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, student ID, or class" />
              </div>
              <label className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Account status
                <select aria-label="Account status" className="mt-1.5 block h-10 rounded-lg border border-border-medium bg-surface px-3 text-sm normal-case tracking-normal" value={activation} onChange={(e) => setActivation(e.target.value)}>
                  <option value="">All</option>
                  <option value="pending">Not created</option>
                  <option value="activated">Created</option>
                </select>
              </label>
              <Button type="button" variant="secondary" onClick={() => void load()}>Apply</Button>
              <Button
                type="button"
                variant="primary"
                disabled={provisioning || selected.size === 0}
                onClick={() => void provisionSelected()}
              >
                {provisioning
                  ? "Provisioning…"
                  : `Create Accounts & Send Credentials${selected.size ? ` (${selected.size})` : ""}`}
              </Button>
            </div>

            {loading ? <Spinner className="my-10" /> : students.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="No eligible student records" description="Add students or adjust your roster filters." />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-light text-[11px] uppercase tracking-wider text-text-muted">
                      <th className="py-2 pr-3">Select</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Student ID</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Account</th>
                      <th className="py-2 pr-3">Credential email</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => {
                      const emailValid = hasValidEmail(student);
                      const canSelect = !student.accountActivated && emailValid;
                      return (
                        <tr key={student.id} className="border-b border-border-light">
                          <td className="py-3 pr-3">
                            <input
                              aria-label={`Select ${student.fullName}`}
                              type="checkbox"
                              checked={selected.has(student.id)}
                              disabled={!canSelect}
                              onChange={() => toggleStudent(student.id)}
                            />
                          </td>
                          <td className="py-3 pr-3">
                            <div className="font-medium text-text-primary">{student.fullName}</div>
                            <div className="text-xs text-text-muted">{student.classGrade}{student.section ? ` / ${student.section}` : ""}</div>
                          </td>
                          <td className="py-3 pr-3">{student.studentCode}</td>
                          <td className="py-3 pr-3">
                            {emailValid ? (
                              <span className="text-xs text-text-secondary">{student.email ?? "On file"}</span>
                            ) : (
                              <Badge color="red">Email missing</Badge>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <Badge color={student.accountActivated ? "green" : "yellow"}>
                              {student.accountActivated ? "Created" : "Not created"}
                            </Badge>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge
                              color={
                                student.credentialEmailStatus === "SENT"
                                  ? "green"
                                  : student.credentialEmailStatus === "FAILED"
                                    ? "red"
                                    : "yellow"
                              }
                            >
                              {student.credentialEmailStatus === "SENT"
                                ? "ACCEPTED (SMTP)"
                                : student.credentialEmailStatus ?? (student.accountActivated ? "Cleared / Active" : emailValid ? "Not sent" : "Email required")}
                            </Badge>
                            {student.credentialEmailStatus === "SENT" && (
                              <p className="mt-1 text-[11px] text-text-muted max-w-[220px]">
                                Accepted by Gmail SMTP queue; ask student to check Inbox, Spam, or All Mail.
                              </p>
                            )}
                            {student.credentialEmailStatus === "FAILED" && student.credentialEmailFailureReason && (
                              <p className="mt-1 text-[11px] text-danger-700 max-w-[220px]">
                                {student.credentialEmailFailureReason}
                              </p>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="flex flex-wrap gap-2">
                              <Button type="button" variant="outline" size="sm" onClick={() => beginEdit(student)}>
                                Edit
                              </Button>
                              {student.accountActivated && (
                                <Button type="button" variant="outline" size="sm" onClick={() => void reissueCredentials(student.id)}>
                                  Reissue credentials
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {editingStudent && (
            <Card>
              <h3 className="text-sm font-semibold text-text-primary">Edit {editingStudent.fullName}</h3>
              <form className="mt-3 space-y-3" onSubmit={(e) => void saveEdit(e)}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Student ID" value={editStudentCode} onChange={(e) => setEditStudentCode(e.target.value)} required />
                  <Input label="Full name" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} required />
                  <Input label="Class / grade" value={editClassGrade} onChange={(e) => setEditClassGrade(e.target.value)} required />
                  <Input label="Section" value={editSection} onChange={(e) => setEditSection(e.target.value)} />
                  <Input label="Registered Gmail / Email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                </div>
                {editError && <ErrorBanner message={editError} />}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={savingEdit}>{savingEdit ? "Saving…" : "Save changes"}</Button>
                  <Button type="button" size="sm" variant="outline" disabled={savingEdit} onClick={() => setEditingStudent(null)}>Cancel</Button>
                </div>
              </form>
            </Card>
          )}

          {provisioningResults.length > 0 && (
            <Card>
              <h2 className="text-sm font-semibold text-text-primary">Provisioning results</h2>
              <div className="mt-3 space-y-2 text-sm">
                {provisioningResults.map((item) => {
                  const student = students.find((candidate) => candidate.id === item.studentId);
                  return (
                    <p
                      key={item.studentId}
                      className={item.emailStatus === "FAILED" || !item.accountCreated ? "text-danger-700" : "text-success-700"}
                    >
                      {student?.studentCode ?? item.studentId}: {item.message}
                    </p>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
