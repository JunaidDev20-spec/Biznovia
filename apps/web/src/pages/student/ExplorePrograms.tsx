import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Icon,
  Input,
  Skeleton,
} from "../../components/ui.tsx";

interface StudentProgram {
  id: string;
  name: string;
  description: string | null;
  objectives: string | null;
  eligibility: string | null;
  participationRules: string | null;
  schoolPolicy: string | null;
  requireGuardianConsent: boolean;
  startDate: string;
  endDate: string;
  status: string;
  academicYear: { id: string; name: string; status: string };
  _count: { enrollments: number };
  enrollment: {
    id: string;
    status: string;
    enrolledAt: string;
  } | null;
  isSelected: boolean;
}

export default function ExplorePrograms() {
  const [programs, setPrograms] = useState<StudentProgram[]>([]);
  const [selectedProgram, setSelectedProgram] = useState<StudentProgram | null>(null);
  const [filter, setFilter] = useState<"all" | "selected">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<StudentProgram[]>("/api/students/programs")
      .then((rows) => {
        setPrograms(rows);
        setSelectedProgram((prev) =>
          prev ? rows.find((item) => item.id === prev.id) ?? null : null,
        );
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelectProgram = async (program: StudentProgram) => {
    setSelectingId(program.id);
    setError("");
    setSuccessMessage("");
    try {
      await api.post(`/api/students/programs/${program.id}/select`);
      setSuccessMessage(`You have selected "${program.name}". You can now submit your idea under this program.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to select program");
    } finally {
      setSelectingId(null);
    }
  };

  const filtered = programs.filter((program) => {
    if (filter === "selected" && !program.isSelected) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      program.name.toLowerCase().includes(q) ||
      (program.description ?? "").toLowerCase().includes(q) ||
      (program.objectives ?? "").toLowerCase().includes(q) ||
      (program.eligibility ?? "").toLowerCase().includes(q)
    );
  });

  const selectedCount = programs.filter((p) => p.isSelected).length;

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Entrepreneurship Discovery
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            Explore Programs
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            Browse published programs at your institution, choose the ones that fit your interests, and submit your own ideas.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Available</span>
            <span className="font-semibold text-text-primary">{programs.length}</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border-light bg-surface px-3 py-1.5 text-[11px] shadow-xs">
            <span className="font-medium text-text-muted">Selected</span>
            <span className="font-semibold text-brand-600">{selectedCount}</span>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
        >
          <span>{successMessage}</span>
          <Link to="/student/ideas" className="font-semibold underline shrink-0">
            Go to My Ideas
          </Link>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border-light bg-surface p-1 shadow-xs w-fit">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors",
              filter === "all"
                ? "bg-brand-600 text-white"
                : "text-text-secondary hover:text-text-primary",
            )}
          >
            All Programs ({programs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("selected")}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-semibold transition-colors",
              filter === "selected"
                ? "bg-brand-600 text-white"
                : "text-text-secondary hover:text-text-primary",
            )}
          >
            My Selected ({selectedCount})
          </button>
        </div>
        <div className="w-full sm:w-72">
          <Input
            placeholder="Search programs by name, objective..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search programs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <EmptyState
            title={filter === "selected" ? "No selected programs yet" : "No published programs available"}
            description={
              filter === "selected"
                ? "Browse published programs and select one that matches your entrepreneurship goals."
                : "Your institution has not published any programs yet. Check back soon."
            }
            action={
              filter === "selected" ? (
                <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
                  Browse all programs
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className={cn("grid gap-5", selectedProgram ? "lg:grid-cols-[1fr_380px]" : "md:grid-cols-2 lg:grid-cols-3")}>
          <div className={cn("grid gap-5", selectedProgram ? "md:grid-cols-1 xl:grid-cols-2" : "contents")}>
            {filtered.map((program) => {
              const isActiveCard = selectedProgram?.id === program.id;
              return (
                <div
                  key={program.id}
                  className={cn(
                    "flex flex-col rounded-xl border bg-surface shadow-xs transition-all duration-150",
                    isActiveCard ? "border-brand-500 ring-2 ring-brand-100" : "border-border-light hover:border-border-medium hover:shadow-sm",
                  )}
                >
                  <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-text-primary leading-snug">
                        {program.name}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {program.academicYear.name} · {formatDate(program.startDate)} – {formatDate(program.endDate)}
                      </p>
                    </div>
                    {program.isSelected ? (
                      <Badge color="green" variant="dot">Selected</Badge>
                    ) : (
                      <Badge color="blue" variant="dot">Open</Badge>
                    )}
                  </div>

                  <div className="px-5 pb-4 flex-1 space-y-2.5 text-[12px]">
                    <p className="text-text-secondary line-clamp-3">
                      {program.description || "No description provided."}
                    </p>
                    {program.objectives && (
                      <div className="rounded-lg bg-surface-50 border border-border-light p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-0.5">
                          Objectives
                        </p>
                        <p className="text-text-primary line-clamp-2">{program.objectives}</p>
                      </div>
                    )}
                    {program.eligibility && (
                      <p className="text-[11px] text-text-muted">
                        <span className="font-semibold text-text-secondary">Eligibility:</span> {program.eligibility}
                      </p>
                    )}
                  </div>

                  <div className="border-t border-border-light px-5 py-3.5 flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedProgram(isActiveCard ? null : program)}
                    >
                      {isActiveCard ? "Hide Details" : "View Details"}
                    </Button>
                    {program.isSelected ? (
                      <Link to={`/student/ideas?programId=${program.id}`} className="flex-1">
                        <Button size="sm" variant="primary" className="w-full gap-1.5">
                          <Icon path="M12 4v16m8-8H4" size={13} />
                          Submit Idea
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        className="flex-1"
                        disabled={selectingId === program.id}
                        onClick={() => void handleSelectProgram(program)}
                      >
                        {selectingId === program.id ? "Selecting…" : "Select Program"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedProgram && (
            <aside className="rounded-xl border border-border-light bg-surface p-5 shadow-xs h-fit lg:sticky lg:top-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
                    Program Details
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-text-primary">{selectedProgram.name}</h2>
                  <p className="text-xs text-text-muted">
                    {selectedProgram.academicYear.name} · {formatDate(selectedProgram.startDate)} – {formatDate(selectedProgram.endDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProgram(null)}
                  className="text-xs text-text-muted hover:text-text-primary px-2 py-1"
                  aria-label="Close program details"
                >
                  Close
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Description</p>
                  <p className="mt-1 text-text-secondary whitespace-pre-line">
                    {selectedProgram.description || "No description provided."}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Objectives</p>
                  <p className="mt-1 text-text-secondary whitespace-pre-line">
                    {selectedProgram.objectives || "No objectives specified."}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Eligibility</p>
                  <p className="mt-1 text-text-secondary whitespace-pre-line">
                    {selectedProgram.eligibility || "Open to all eligible students in your institution."}
                  </p>
                </div>
                {selectedProgram.participationRules && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Participation Rules
                    </p>
                    <p className="mt-1 text-text-secondary whitespace-pre-line">
                      {selectedProgram.participationRules}
                    </p>
                  </div>
                )}
                {selectedProgram.schoolPolicy && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      School Policy
                    </p>
                    <p className="mt-1 text-text-secondary whitespace-pre-line">
                      {selectedProgram.schoolPolicy}
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-border-light flex gap-2">
                {selectedProgram.isSelected ? (
                  <Link to={`/student/ideas?programId=${selectedProgram.id}`} className="w-full">
                    <Button variant="primary" className="w-full">
                      Submit Idea in This Program
                    </Button>
                  </Link>
                ) : (
                  <Button
                    variant="primary"
                    className="w-full"
                    disabled={selectingId === selectedProgram.id}
                    onClick={() => void handleSelectProgram(selectedProgram)}
                  >
                    {selectingId === selectedProgram.id ? "Selecting…" : "Select Program"}
                  </Button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
