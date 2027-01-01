import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "../../components/ui.tsx";

type IdeaStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "REVISION_REQUESTED";

interface StudentProgram {
  id: string;
  name: string;
  academicYear: { id: string; name: string };
  isSelected: boolean;
}

interface ReviewHistoryEntry {
  id: string;
  previousStatus: IdeaStatus;
  newStatus: IdeaStatus;
  feedback: string | null;
  reviewedAt: string;
  reviewer: { id: string; name: string; role: string };
}

interface IdeaSubmission {
  id: string;
  programId: string;
  title: string;
  problemStatement: string;
  proposedSolution: string;
  innovationDescription: string;
  expectedImpact: string;
  supportingInfo: string | null;
  status: IdeaStatus;
  submittedAt: string | null;
  feedback: string | null;
  updatedAt: string;
  program: {
    id: string;
    name: string;
    status: string;
    academicYear: { id: string; name: string };
  };
  reviewHistory?: ReviewHistoryEntry[];
  businessPlan?: { id: string; name: string; status: string } | null;
}

const emptyForm = {
  programId: "",
  title: "",
  problemStatement: "",
  proposedSolution: "",
  innovationDescription: "",
  expectedImpact: "",
  supportingInfo: "",
};

const statusMeta: Record<
  IdeaStatus,
  { label: string; color: "slate" | "blue" | "yellow" | "green" | "red" }
> = {
  DRAFT: { label: "Draft", color: "slate" },
  SUBMITTED: { label: "Submitted", color: "blue" },
  UNDER_REVIEW: { label: "Under Review", color: "yellow" },
  APPROVED: { label: "Approved", color: "green" },
  REJECTED: { label: "Rejected", color: "red" },
  REVISION_REQUESTED: { label: "Revision Requested", color: "yellow" },
};

export default function MyIdeas() {
  const [searchParams] = useSearchParams();
  const initialProgramId = searchParams.get("programId") ?? "";

  const [selectedPrograms, setSelectedPrograms] = useState<StudentProgram[]>([]);
  const [ideas, setIdeas] = useState<IdeaSubmission[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get<StudentProgram[]>("/api/students/programs"),
      api.get<IdeaSubmission[]>("/api/students/ideas"),
    ])
      .then(([programs, myIdeas]) => {
        const chosen = programs.filter((p) => p.isSelected);
        setSelectedPrograms(chosen);
        setIdeas(myIdeas);
        setForm((prev) => {
          if (prev.programId) return prev;
          const preferred =
            chosen.find((p) => p.id === initialProgramId)?.id ?? chosen[0]?.id ?? "";
          return { ...prev, programId: preferred };
        });
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [initialProgramId]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key: keyof typeof emptyForm, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const resetForm = () => {
    setEditingId(null);
    setValidationError("");
    setForm({
      ...emptyForm,
      programId:
        selectedPrograms.find((p) => p.id === initialProgramId)?.id ??
        selectedPrograms[0]?.id ??
        "",
    });
  };

  const beginEdit = (idea: IdeaSubmission) => {
    setEditingId(idea.id);
    setError("");
    setValidationError("");
    setSuccessMessage("");
    setForm({
      programId: idea.programId,
      title: idea.title,
      problemStatement: idea.problemStatement,
      proposedSolution: idea.proposedSolution,
      innovationDescription: idea.innovationDescription,
      expectedImpact: idea.expectedImpact,
      supportingInfo: idea.supportingInfo ?? "",
    });
  };

  const validateForm = () => {
    if (!form.programId) return "Please select a program first.";
    if (!form.title.trim()) return "Idea title is required.";
    if (!form.problemStatement.trim()) return "Problem statement is required.";
    if (!form.proposedSolution.trim()) return "Proposed solution is required.";
    if (!form.innovationDescription.trim()) return "Description of the innovation is required.";
    if (!form.expectedImpact.trim()) return "Expected impact or outcome is required.";
    return "";
  };

  const handleSave = async (shouldSubmit: boolean) => {
    setError("");
    setSuccessMessage("");
    const validation = validateForm();
    if (validation) {
      setValidationError(validation);
      return;
    }
    setValidationError("");

    if (shouldSubmit) setSubmitting(true);
    else setSaving(true);

    try {
      const payload = {
        programId: form.programId,
        title: form.title.trim(),
        problemStatement: form.problemStatement.trim(),
        proposedSolution: form.proposedSolution.trim(),
        innovationDescription: form.innovationDescription.trim(),
        expectedImpact: form.expectedImpact.trim(),
        supportingInfo: form.supportingInfo.trim() || undefined,
      };

      const saved = editingId
        ? await api.patch<IdeaSubmission>(`/api/students/ideas/${editingId}`, {
            title: payload.title,
            problemStatement: payload.problemStatement,
            proposedSolution: payload.proposedSolution,
            innovationDescription: payload.innovationDescription,
            expectedImpact: payload.expectedImpact,
            supportingInfo: payload.supportingInfo,
          })
        : await api.post<IdeaSubmission>("/api/students/ideas", payload);

      if (shouldSubmit) {
        await api.post(`/api/students/ideas/${saved.id}/submit`);
        setSuccessMessage(`"${saved.title}" has been submitted for review.`);
      } else {
        setSuccessMessage(`"${saved.title}" has been saved as a draft.`);
      }
      resetForm();
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save idea");
    } finally {
      setSaving(false);
      setSubmitting(false);
    }
  };

  const handleSubmitExisting = async (idea: IdeaSubmission) => {
    setError("");
    setSuccessMessage("");
    setSubmitting(true);
    try {
      await api.post(`/api/students/ideas/${idea.id}/submit`);
      setSuccessMessage(`"${idea.title}" has been submitted.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit idea");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Student Innovation
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            My Ideas &amp; Submissions
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Develop and submit your own innovation or business ideas under the programs you have selected.
          </p>
        </div>
        <Link to="/student/programs">
          <Button variant="outline" size="sm">
            Explore Programs
          </Button>
        </Link>
      </div>

      {error && <ErrorBanner message={error} />}
      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700"
        >
          {successMessage}
        </div>
      )}

      {selectedPrograms.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <EmptyState
            title="Select a program before submitting an idea"
            description="Explore published programs at your institution and select one that fits your interest first."
            action={
              <Link to="/student/programs">
                <Button variant="primary" size="sm">
                  Explore Programs
                </Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          {/* ── Idea Form ───────────────────────────────────────────────────── */}
          <div className="rounded-xl border border-border-light bg-surface p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-text-primary">
                  {editingId ? "Edit Idea Submission" : "Submit a New Idea"}
                </h2>
                <p className="text-xs text-text-muted">
                  You own your idea. The selected program provides context and opportunity.
                </p>
              </div>
              {editingId && (
                <Button size="sm" variant="outline" onClick={resetForm}>
                  New Idea
                </Button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSave(true);
              }}
              className="space-y-3.5"
            >
              <Select
                label="Selected Program"
                value={form.programId}
                onChange={(e) => setField("programId", e.target.value)}
                disabled={Boolean(editingId)}
                required
              >
                {selectedPrograms.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.name} ({program.academicYear.name})
                  </option>
                ))}
              </Select>

              <Input
                label="Idea Title"
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                placeholder="e.g. Smart Agricultural Monitoring Device"
                required
              />

              <Textarea
                label="Problem Statement"
                value={form.problemStatement}
                onChange={(e) => setField("problemStatement", e.target.value)}
                rows={3}
                placeholder="What real-world problem are you solving?"
                required
              />

              <Textarea
                label="Proposed Solution"
                value={form.proposedSolution}
                onChange={(e) => setField("proposedSolution", e.target.value)}
                rows={3}
                placeholder="How does your idea solve this problem?"
                required
              />

              <Textarea
                label="Description of the Innovation"
                value={form.innovationDescription}
                onChange={(e) => setField("innovationDescription", e.target.value)}
                rows={3}
                placeholder="Describe what makes your innovation unique or practical."
                required
              />

              <Textarea
                label="Expected Impact or Outcome"
                value={form.expectedImpact}
                onChange={(e) => setField("expectedImpact", e.target.value)}
                rows={2}
                placeholder="Who benefits and what measurable outcome do you expect?"
                required
              />

              <Textarea
                label="Supporting Information (Optional)"
                value={form.supportingInfo}
                onChange={(e) => setField("supportingInfo", e.target.value)}
                rows={2}
                placeholder="Links, prototype notes, or resources needed"
              />

              {validationError && <ErrorBanner message={validationError} />}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving || submitting}
                  onClick={() => void handleSave(false)}
                >
                  {saving ? "Saving…" : "Save as Draft"}
                </Button>
                <Button type="submit" variant="primary" disabled={saving || submitting}>
                  {submitting ? "Submitting…" : "Submit Idea"}
                </Button>
              </div>
            </form>
          </div>

          {/* ── Submissions Tracker ─────────────────────────────────────────── */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border-light bg-surface p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    Submission Tracker
                  </h2>
                  <p className="text-xs text-text-muted">
                    {ideas.length} idea{ideas.length !== 1 ? "s" : ""} recorded
                  </p>
                </div>
              </div>

              {ideas.length === 0 ? (
                <EmptyState
                  title="No ideas submitted yet"
                  description="Use the form to draft or submit your first innovation idea."
                  size="compact"
                />
              ) : (
                <div className="space-y-3">
                  {ideas.map((idea) => {
                    const meta = statusMeta[idea.status] ?? { label: idea.status, color: "slate" as const };
                    const canEdit = idea.status === "DRAFT" || idea.status === "REVISION_REQUESTED";
                    return (
                      <div
                        key={idea.id}
                        className={cn(
                          "rounded-xl border border-border-light p-4 space-y-2.5",
                          editingId === idea.id && "border-brand-500 bg-brand-50/20",
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-text-primary truncate">
                              {idea.title}
                            </h3>
                            <p className="text-[11px] text-text-muted">
                              {idea.program.name} · {idea.program.academicYear.name}
                            </p>
                          </div>
                          <Badge color={meta.color} variant="dot">
                            {meta.label}
                          </Badge>
                        </div>

                        <p className="text-xs text-text-secondary line-clamp-2">
                          {idea.problemStatement}
                        </p>

                        {idea.feedback && (
                          <div
                            className={cn(
                              "rounded-lg border px-3 py-2 text-xs",
                              idea.status === "REJECTED"
                                ? "bg-danger-50 border-danger-200 text-danger-800"
                                : "bg-warning-50 border-warning-200 text-warning-800",
                            )}
                          >
                            <span className="font-semibold">
                              {idea.status === "REJECTED" ? "Rejection reason:" : "Teacher feedback:"}
                            </span>{" "}
                            {idea.feedback}
                          </div>
                        )}

                        {idea.status === "APPROVED" && (
                          <div className="rounded-lg border border-success-200 bg-success-50 px-3 py-2.5 text-xs text-success-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <span>
                              Eligible for business-plan development.
                            </span>
                            <Link
                              to={`/student/business-plan?programId=${idea.programId}&ideaId=${idea.id}`}
                              className="font-semibold underline shrink-0"
                            >
                              {idea.businessPlan ? "View Business Plan" : "Start Business Plan"}
                            </Link>
                          </div>
                        )}

                        {expandedId === idea.id && (
                          <div className="rounded-lg border border-border-light bg-surface-50 p-3 space-y-2 text-xs">
                            <div>
                              <p className="font-semibold text-text-muted uppercase text-[10px]">Problem Statement</p>
                              <p className="text-text-primary mt-0.5 whitespace-pre-line">{idea.problemStatement}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-text-muted uppercase text-[10px]">Proposed Solution</p>
                              <p className="text-text-primary mt-0.5 whitespace-pre-line">{idea.proposedSolution}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-text-muted uppercase text-[10px]">Innovation Description</p>
                              <p className="text-text-primary mt-0.5 whitespace-pre-line">{idea.innovationDescription}</p>
                            </div>
                            <div>
                              <p className="font-semibold text-text-muted uppercase text-[10px]">Expected Impact</p>
                              <p className="text-text-primary mt-0.5 whitespace-pre-line">{idea.expectedImpact}</p>
                            </div>
                            {idea.supportingInfo && (
                              <div>
                                <p className="font-semibold text-text-muted uppercase text-[10px]">Supporting Information</p>
                                <p className="text-text-secondary mt-0.5 whitespace-pre-line">{idea.supportingInfo}</p>
                              </div>
                            )}
                            {idea.reviewHistory && idea.reviewHistory.length > 0 && (
                              <div className="pt-2 border-t border-border-light space-y-1.5">
                                <p className="font-semibold text-text-muted uppercase text-[10px]">Review History</p>
                                {idea.reviewHistory.map((entry) => (
                                  <div key={entry.id} className="rounded border border-border-light bg-surface p-2">
                                    <div className="flex justify-between text-[11px]">
                                      <span className="font-semibold text-text-primary">
                                        {statusMeta[entry.previousStatus]?.label ?? entry.previousStatus} → {statusMeta[entry.newStatus]?.label ?? entry.newStatus}
                                      </span>
                                      <span className="text-text-muted">{formatDate(entry.reviewedAt)}</span>
                                    </div>
                                    <p className="text-[11px] text-text-muted">Reviewer: {entry.reviewer.name}</p>
                                    {entry.feedback && <p className="text-text-secondary mt-0.5">{entry.feedback}</p>}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 text-[11px] text-text-muted">
                          <span>
                            {idea.submittedAt
                              ? `Submitted ${formatDate(idea.submittedAt)}`
                              : `Updated ${formatDate(idea.updatedAt)}`}
                          </span>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setExpandedId((prev) => (prev === idea.id ? null : idea.id))}
                            >
                              {expandedId === idea.id ? "Hide Details" : "View Details"}
                            </Button>
                            {canEdit && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => beginEdit(idea)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={submitting}
                                  onClick={() => void handleSubmitExisting(idea)}
                                >
                                  Submit
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
