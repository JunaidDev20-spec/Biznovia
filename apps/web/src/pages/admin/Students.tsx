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
  credentialEmailStatus?: "PENDING" | "SENT" | "FAILED" | null;
  credentialEmailFailureReason?: string | null;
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
  accountCreatedCount?: number;
  emailSentCount?: number;
  emailFailedCount?: number;
  provisioningFailedCount?: number;
  provisioning?: Array<{ rowNumber: number; studentId: string; accountCreated: boolean; emailStatus: "SENT" | "FAILED" | "PENDING" | "NOT_ATTEMPTED"; message: string }>;
  rejected: ImportIssue[];
  duplicates: ImportIssue[];
}

interface RosterResponse {
  students: RosterStudent[];
  total: number;
}

const PAGE_SIZE = 50;

function parseRosterResponse(value: unknown): RosterResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Student roster service returned an unexpected response.");
  }

  const response = value as Partial<RosterResponse>;
  if (!Array.isArray(response.students) || typeof response.total !== "number") {
    throw new Error("Student roster service returned an unexpected response.");
  }

  return { students: response.students, total: response.total };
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
  const [editing, setEditing] = useState(false);
  const [editStudentCode, setEditStudentCode] = useState("");
  const [editFullName, setEditFullName] = useState("");
  const [editClassGrade, setEditClassGrade] = useState("");
  const [editSection, setEditSection] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [page, setPage] = useState(1);
  const [provisioning, setProvisioning] = useState(false);
  const [credentialNotice, setCredentialNotice] = useState("");
  const [credentialNoticeFailed, setCredentialNoticeFailed] = useState(false);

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

  const load = (nextQuery = query, nextActivation = activation, nextStatus = status, nextPage = page) => {
    const params = new URLSearchParams();
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    if (nextActivation) params.set("activation", nextActivation);
    if (nextStatus) params.set("status", nextStatus);
    params.set("page", String(nextPage));
    params.set("pageSize", String(PAGE_SIZE));
    const suffix = `?${params.toString()}`;
    setPage(nextPage);
    setLoading(true);
    api
      .get<unknown>(`/api/admin/students${suffix}`)
      .then(parseRosterResponse)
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
    const params = new URLSearchParams({ page: "1", pageSize: String(PAGE_SIZE) });
    api
      .get<unknown>(`/api/admin/students?${params.toString()}`)
      .then(parseRosterResponse)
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
        email: email.trim(),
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

  const provisionAccount = async (student: RosterStudent) => {
    setProvisioning(true);
    setCredentialNotice("");
    setError("");
    try {
      const result = await api.post<{
        message: string;
        emailStatus: "SENT" | "FAILED" | "PENDING";
        failureReason?: string;
        account: NonNullable<RosterStudent["account"]>;
      }>(`/api/admin/students/${student.id}/provision`);
      setCredentialNotice(result.message);
      setCredentialNoticeFailed(result.emailStatus === "FAILED");
      setSelected({
        ...student,
        accountActivated: true,
        account: result.account,
        credentialEmailStatus: result.emailStatus,
        credentialEmailFailureReason: result.failureReason ?? null,
      });
      load(query, activation, status, page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not provision the student account");
    } finally {
      setProvisioning(false);
    }
  };

  const resendCredentials = async (student: RosterStudent) => {
    setProvisioning(true);
    setCredentialNotice("");
    setError("");
    try {
      const result = await api.post<{
        message: string;
        status: "SENT" | "FAILED";
        failureReason?: string;
      }>(`/api/admin/students/${student.id}/credential-email/resend`);
      setCredentialNotice(result.message);
      setCredentialNoticeFailed(result.status === "FAILED");
      setSelected({
        ...student,
        credentialEmailStatus: result.status,
        credentialEmailFailureReason: result.status === "SENT" ? null : (result.failureReason ?? null),
      });
      load(query, activation, status, page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend credential email");
    } finally {
      setProvisioning(false);
    }
  };

  const beginEdit = (student: RosterStudent) => {
    setEditStudentCode(student.studentCode);
    setEditFullName(student.fullName);
    setEditClassGrade(student.classGrade);
    setEditSection(student.section ?? "");
    setEditEmail(student.email ?? "");
    setEditError("");
    setEditing(true);
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSavingEdit(true);
    setEditError("");
    try {
      const updated = await api.patch<RosterStudent>(`/api/admin/students/${selected.id}`, {
        studentCode: editStudentCode.trim(),
        fullName: editFullName.trim(),
        classGrade: editClassGrade.trim(),
        section: editSection.trim() || null,
        email: editEmail.trim() || null,
      });
      setSelected(updated);
      setEditing(false);
      load(query, activation, status, page);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not update the student");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb="School Management"
        title="Student roster"
        description="Adding a student creates a roster record only. Provision an account separately when ready."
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
              <Input id="student-email" label="Personal email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} helper="Required before an account can be provisioned." required />
              {formError && <ErrorBanner message={formError} />}
              <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add student"}</Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold text-text-primary">Import CSV</h2>
            <p className="mt-1 text-xs text-text-muted">Required columns: student ID, full name, class/grade, and a valid personal email. Invalid or missing-email rows are rejected.</p>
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
                {importSummary.provisioning && (
                  <p className="font-medium text-text-secondary">
                    {importSummary.accountCreatedCount ?? 0} accounts provisioned, {importSummary.emailSentCount ?? 0} credential emails sent, {importSummary.emailFailedCount ?? 0} email deliveries failed, {importSummary.provisioningFailedCount ?? 0} provisioning failures.
                  </p>
                )}
                {[...importSummary.rejected, ...importSummary.duplicates].map((issue) => (
                  <p key={`${issue.rowNumber}-${issue.message}`} className="text-danger-600">
                    Row {issue.rowNumber}{issue.studentCode ? ` (${issue.studentCode})` : ""}: {issue.message}
                  </p>
                ))}
                {importSummary.provisioning?.filter((result) => result.emailStatus === "FAILED" || !result.accountCreated).map((result) => (
                  <p key={`provision-${result.rowNumber}`} className="text-danger-600">
                    Row {result.rowNumber} ({result.studentId}): {result.message}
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
            <Button type="button" variant="secondary" onClick={() => load(query, activation, status, 1)}>Apply</Button>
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
                <div className="mt-3 flex items-center justify-between gap-3 text-xs text-text-muted">
                  <span>Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => load(query, activation, status, page - 1)}>Previous</Button>
                    <Button type="button" size="sm" variant="outline" disabled={page >= Math.ceil(total / PAGE_SIZE)} onClick={() => load(query, activation, status, page + 1)}>Next</Button>
                  </div>
                </div>
            </div>
          )}

          {selected && (
            <div className="mt-5 rounded-lg border border-border-light p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-text-primary">{selected.fullName}</h3>
                  {!editing && <Button type="button" size="sm" variant="outline" onClick={() => beginEdit(selected)}>Edit record</Button>}
                </div>
                {editing ? (
                  <form className="mt-3 space-y-3" onSubmit={(event) => void saveEdit(event)}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input label="Student ID" value={editStudentCode} onChange={(event) => setEditStudentCode(event.target.value)} required />
                      <Input label="Full name" value={editFullName} onChange={(event) => setEditFullName(event.target.value)} required />
                      <Input label="Class / grade" value={editClassGrade} onChange={(event) => setEditClassGrade(event.target.value)} required />
                      <Input label="Section" value={editSection} onChange={(event) => setEditSection(event.target.value)} />
                      <Input label="Personal email" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} />
                    </div>
                    {editError && <ErrorBanner message={editError} />}
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" disabled={savingEdit}>{savingEdit ? "Saving…" : "Save changes"}</Button>
                      <Button type="button" size="sm" variant="outline" disabled={savingEdit} onClick={() => setEditing(false)}>Cancel</Button>
                    </div>
                  </form>
                ) : (
                  <>
                    {credentialNotice && <div className={`mt-3 rounded-lg border px-3 py-2 text-sm ${credentialNoticeFailed ? "border-danger-200 bg-danger-50 text-danger-700" : "border-success-200 bg-success-50 text-success-700"}`}>{credentialNotice}</div>}
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <div><dt className="text-text-muted">Student ID</dt><dd>{selected.studentCode}</dd></div>
                      <div><dt className="text-text-muted">Class</dt><dd>{selected.classGrade}{selected.section ? ` / ${selected.section}` : ""}</dd></div>
                      <div><dt className="text-text-muted">Roster email</dt><dd>{selected.email ?? "Not collected"}</dd></div>
                      <div><dt className="text-text-muted">Account</dt><dd>{selected.account ? `${selected.account.name} (${selected.account.email})` : "Not activated"}</dd></div>
                      <div>
                        <dt className="text-text-muted">Credential email</dt>
                        <dd>
                          {selected.credentialEmailStatus ?? (selected.accountActivated ? "Not applicable / cleared" : "Not sent")}
                          {selected.credentialEmailStatus === "FAILED" && selected.credentialEmailFailureReason ? (
                            <span className="block text-xs text-danger-700 mt-0.5">{selected.credentialEmailFailureReason}</span>
                          ) : null}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4">
                      {selected.status === "ACTIVE" && !selected.accountActivated && (
                        <Button type="button" size="sm" disabled={provisioning} onClick={() => void provisionAccount(selected)}>
                          {provisioning ? "Provisioning..." : "Create account & send credentials"}
                        </Button>
                      )}
                      {selected.accountActivated && (
                        <Button type="button" size="sm" variant="outline" disabled={provisioning} onClick={() => void resendCredentials(selected)}>
                          {provisioning ? "Sending..." : "Resend credential email"}
                        </Button>
                      )}
                      {selected.status === "ACTIVE" ? (
                        <Button type="button" variant="danger" size="sm" onClick={() => void setRecordStatus(selected, "INACTIVE")}>Mark inactive</Button>
                      ) : (
                        <Button type="button" variant="secondary" size="sm" onClick={() => void setRecordStatus(selected, "ACTIVE")}>Mark active</Button>
                      )}
                    </div>
                  </>
                )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
