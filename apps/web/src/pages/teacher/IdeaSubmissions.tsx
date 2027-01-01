import { useCallback, useEffect, useMemo, useState } from "react";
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
  reviewedAt: string | null;
  feedback: string | null;
  updatedAt: string;
  program: {
    id: string;
    name: string;
    status: string;
    academicYear: { id: string; name: string };
  };
  student: {
    id: string;
    name: string;
    username: string;
    institutionStudent: {
      studentCode: string;
      classGrade: string;
      section: string | null;
    } | null;
  };
  reviewedBy: { id: string; name: string } | null;
  reviewHistory: ReviewHistoryEntry[];
}

interface ProgramOption {
  id: string;
  name: string;
}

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

function isPendingStatus(status: IdeaStatus) {
  return status === "SUBMITTED" || status === "UNDER_REVIEW";
}

export default function TeacherIdeaSubmissions() {
  const [ideas, setIdeas] = useState<IdeaSubmission[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [programFilter, setProgramFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      api.get<IdeaSubmission[]>("/api/ideas"),
      api.get<ProgramOption[]>("/api/programs"),
    ])
      .then(([ideaRows, programRows]) => {
        setIdeas(ideaRows);
        setPrograms(programRows);
        setSelectedId((prev) =>
          prev && ideaRows.some((item) => item.id === prev)
            ? prev
            : ideaRows[0]?.id ?? null,
        );
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (programFilter && idea.programId !== programFilter) return false;
      if (statusFilter === "PENDING" && !isPendingStatus(idea.status)) return false;
      if (statusFilter && statusFilter !== "PENDING" && idea.status !== statusFilter) return false;
      if (!q) return true;
      const studentCode = idea.student.institutionStudent?.studentCode ?? idea.student.username;
      return (
        idea.title.toLowerCase().includes(q) ||
        idea.student.name.toLowerCase().includes(q) ||
        studentCode.toLowerCase().includes(q)
      );
    });
  }, [ideas, programFilter, statusFilter, search]);

  const pendingIdeas = filtered.filter((i) => isPendingStatus(i.status));
  const reviewedIdeas = filtered.filter((i) => !isPendingStatus(i.status));
  const selected = filtered.find((i) => i.id === selectedId) ?? ideas.find((i) => i.id === selectedId) ?? null;

  const groupedByProgram = useMemo(() => {
    const groups = new Map<string, { programName: string; pending: IdeaSubmission[]; reviewed: IdeaSubmission[] }>();
    for (const idea of filtered) {
      const existing = groups.get(idea.programId) ?? {
        programName: idea.program.name,
        pending: [],
        reviewed: [],
      };
      if (isPendingStatus(idea.status)) existing.pending.push(idea);
      else existing.reviewed.push(idea);
      groups.set(idea.programId, existing);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  const handleReview = async (
    decision: "START_REVIEW" | "APPROVE" | "REJECT" | "REQUEST_REVISION",
  ) => {
    if (!selected) return;
    setFeedbackError("");
    setError("");
    setSuccessMessage("");

    const trimmed = feedback.trim();
    if ((decision === "REJECT" || decision === "REQUEST_REVISION") && trimmed.length < 3) {
      setFeedbackError("Please provide meaningful feedback explaining your decision.");
      return;
    }

    setReviewing(true);
    try {
      const updated = await api.post<IdeaSubmission>(`/api/ideas/${selected.id}/review`, {
        decision,
        ...(trimmed ? { feedback: trimmed } : {}),
      });
      setFeedback("");
      const actionLabels = {
        START_REVIEW: "moved to Under Review",
        APPROVE: "approved",
        REJECT: "rejected",
        REQUEST_REVISION: "sent back for revision",
      };
      setSuccessMessage(`"${updated.title}" has been ${actionLabels[decision]}.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record review decision");
    } finally {
      setReviewing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  const totalPending = ideas.filter((i) => isPendingStatus(i.status)).length;
  const totalApproved = ideas.filter((i) => i.status === "APPROVED").length;
  const totalRevision = ideas.filter((i) => i.status === "REVISION_REQUESTED").length;
  const totalRejected = ideas.filter((i) => i.status === "REJECTED").length;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
          Idea Evaluation
        </p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
          Idea Submissions
        </h1>
        <p className="mt-1 text-[13px] text-text-muted">
          Review student innovation ideas under your assigned programs, provide feedback, and approve ideas for business-plan development.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}
      {successMessage && (
        <div role="status" className="rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700">
          {successMessage}
        </div>
      )}

      {/* ── KPI Summary ─────────────────────────────────────────────────────── */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border-light bg-surface p-4 shadow-xs">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Pending Review</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-brand-600">{totalPending}</p>
        </div>
        <div className="rounded-xl border border-border-light bg-surface p-4 shadow-xs">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Approved</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-success-600">{totalApproved}</p>
        </div>
        <div className="rounded-xl border border-border-light bg-surface p-4 shadow-xs">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Revision Requested</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-warning-600">{totalRevision}</p>
        </div>
        <div className="rounded-xl border border-border-light bg-surface p-4 shadow-xs">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">Rejected</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-danger-600">{totalRejected}</p>
        </div>
      </div>

      {/* ── Filters & Search ────────────────────────────────────────────────── */}
      <div className="grid gap-3 md:grid-cols-3 rounded-xl border border-border-light bg-surface p-4 shadow-xs">
        <Select
          label="Program"
          value={programFilter}
          onChange={(e) => setProgramFilter(e.target.value)}
        >
          <option value="">All assigned programs</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </Select>
        <Select
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="PENDING">Pending Review (Submitted &amp; Under Review)</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REVISION_REQUESTED">Revision Requested</option>
          <option value="REJECTED">Rejected</option>
        </Select>
        <Input
          label="Search"
          placeholder="Search by idea title or student name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <EmptyState
            title="No idea submissions found"
            description="No student idea submissions match your current filters."
            action={
              (programFilter || statusFilter || search) ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProgramFilter("");
                    setStatusFilter("");
                    setSearch("");
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          {/* ── Queue Organized by Program ────────────────────────────────── */}
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs text-text-muted px-1">
              <span>{pendingIdeas.length} pending review · {reviewedIdeas.length} reviewed</span>
            </div>

            {groupedByProgram.map(([programId, group]) => (
              <div key={programId} className="rounded-xl border border-border-light bg-surface shadow-xs overflow-hidden">
                <div className="border-b border-border-light bg-surface-50 px-4 py-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-text-primary">{group.programName}</h2>
                  <span className="text-[11px] text-text-muted">
                    {group.pending.length} pending · {group.reviewed.length} reviewed
                  </span>
                </div>

                {group.pending.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-brand-50/40 border-b border-border-light text-[10px] font-semibold uppercase tracking-wider text-brand-700">
                      Pending Review ({group.pending.length})
                    </div>
                    <div className="divide-y divide-border-light">
                      {group.pending.map((idea) => {
                        const meta = statusMeta[idea.status];
                        const studentCode = idea.student.institutionStudent?.studentCode ?? idea.student.username;
                        const isSelected = selected?.id === idea.id;
                        return (
                          <button
                            key={idea.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(idea.id);
                              setFeedback("");
                              setFeedbackError("");
                            }}
                            className={cn(
                              "w-full text-left px-4 py-3.5 transition-colors hover:bg-surface-50",
                              isSelected && "bg-brand-50/50 border-l-4 border-l-brand-500",
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-text-primary">{idea.title}</p>
                              <Badge color={meta.color} variant="dot">{meta.label}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-text-secondary">
                              {idea.student.name} · ID: {studentCode}
                            </p>
                            <p className="mt-0.5 text-[11px] text-text-muted">
                              Submitted {idea.submittedAt ? formatDate(idea.submittedAt) : formatDate(idea.updatedAt)}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {group.reviewed.length > 0 && (
                  <div>
                    <div className="px-4 py-2 bg-surface-50 border-b border-border-light text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Reviewed ({group.reviewed.length})
                    </div>
                    <div className="divide-y divide-border-light">
                      {group.reviewed.map((idea) => {
                        const meta = statusMeta[idea.status];
                        const studentCode = idea.student.institutionStudent?.studentCode ?? idea.student.username;
                        const isSelected = selected?.id === idea.id;
                        return (
                          <button
                            key={idea.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(idea.id);
                              setFeedback("");
                              setFeedbackError("");
                            }}
                            className={cn(
                              "w-full text-left px-4 py-3.5 transition-colors hover:bg-surface-50",
                              isSelected && "bg-brand-50/50 border-l-4 border-l-brand-500",
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-text-primary">{idea.title}</p>
                              <Badge color={meta.color} variant="dot">{meta.label}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-text-secondary">
                              {idea.student.name} · ID: {studentCode}
                            </p>
                            <p className="mt-0.5 text-[11px] text-text-muted">
                              {idea.reviewedAt ? `Reviewed ${formatDate(idea.reviewedAt)}` : ""}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ── Detail & Decision Panel ───────────────────────────────────── */}
          {selected && (
            <div className="rounded-xl border border-border-light bg-surface p-5 shadow-xs space-y-5 h-fit lg:sticky lg:top-6">
              <div className="flex items-start justify-between gap-3 border-b border-border-light pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-text-primary">{selected.title}</h2>
                    <Badge color={statusMeta[selected.status].color} variant="dot">
                      {statusMeta[selected.status].label}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-text-secondary">
                    {selected.student.name} (ID: {selected.student.institutionStudent?.studentCode ?? selected.student.username})
                    {" · "}
                    {selected.program.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Submitted {selected.submittedAt ? formatDate(selected.submittedAt) : "—"}
                    {selected.reviewedAt ? ` · Last reviewed ${formatDate(selected.reviewedAt)}` : ""}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Problem Statement</p>
                  <p className="mt-1 text-text-primary whitespace-pre-line">{selected.problemStatement}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Proposed Solution</p>
                  <p className="mt-1 text-text-primary whitespace-pre-line">{selected.proposedSolution}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Innovation Description</p>
                  <p className="mt-1 text-text-primary whitespace-pre-line">{selected.innovationDescription}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Expected Impact / Outcome</p>
                  <p className="mt-1 text-text-primary whitespace-pre-line">{selected.expectedImpact}</p>
                </div>
                {selected.supportingInfo && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Supporting Information</p>
                    <p className="mt-1 text-text-secondary whitespace-pre-line">{selected.supportingInfo}</p>
                  </div>
                )}
              </div>

              {isPendingStatus(selected.status) && (
                <div className="border-t border-border-light pt-4 space-y-3">
                  <Textarea
                    label="Review Feedback (required for Reject / Request Revision)"
                    value={feedback}
                    onChange={(e) => {
                      setFeedback(e.target.value);
                      setFeedbackError("");
                    }}
                    rows={3}
                    placeholder="Provide constructive guidance or explain your decision..."
                  />
                  {feedbackError && <ErrorBanner message={feedbackError} />}
                  <div className="flex flex-wrap gap-2">
                    {selected.status === "SUBMITTED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reviewing}
                        onClick={() => void handleReview("START_REVIEW")}
                      >
                        Mark Under Review
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={reviewing}
                      onClick={() => void handleReview("APPROVE")}
                    >
                      Approve Idea
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewing}
                      onClick={() => void handleReview("REQUEST_REVISION")}
                    >
                      Request Revision
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={reviewing}
                      onClick={() => void handleReview("REJECT")}
                    >
                      Reject Idea
                    </Button>
                  </div>
                </div>
              )}

              {selected.reviewHistory.length > 0 && (
                <div className="border-t border-border-light pt-4 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Review History
                  </p>
                  <div className="space-y-2">
                    {selected.reviewHistory.map((entry) => (
                      <div key={entry.id} className="rounded-lg border border-border-light bg-surface-50 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text-primary">
                            {statusMeta[entry.previousStatus].label} → {statusMeta[entry.newStatus].label}
                          </span>
                          <span className="text-[11px] text-text-muted">
                            {formatDate(entry.reviewedAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-text-muted">
                          Reviewer: {entry.reviewer.name}
                        </p>
                        {entry.feedback && (
                          <p className="text-text-secondary pt-0.5">{entry.feedback}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
