import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import { cn } from "../../lib/cn.ts";
import {
  Button, Input, Skeleton, Icon,
} from "../../components/ui.tsx";

interface Cohort {
  id: string;
  name: string;
  createdAt: string;
  _count: { teams: number; members: number };
}

interface Team {
  id: string;
  name: string;
  _count: { members: number; businesses: number };
}

interface TeamMember {
  id: string;
  user: { id: string; name: string; username: string; role: string };
  joinedAt: string;
}

type Tab = "teams" | "invitations";

// ─── Local design primitives (Admin Dashboard language) ──────────────────────

function Chip({ children, variant = "neutral" }: { children: React.ReactNode; variant?: "neutral" | "brand" | "warning" | "success" | "danger" }) {
  const styles: Record<string, string> = {
    neutral: "bg-surface-100 text-text-muted border-border-light",
    brand:   "bg-brand-50 text-brand-700 border-brand-200",
    warning: "bg-warning-50 text-warning-700 border-warning-200",
    success: "bg-success-50 text-success-700 border-success-200",
    danger:  "bg-danger-50 text-danger-700 border-danger-200",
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

function CardHead({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-text-primary leading-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-text-muted">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">{badge}{action}</div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TeacherCohortDetail() {
  const { id: cohortId } = useParams<{ id: string }>();
  const [cohort, setCohort] = useState<Cohort | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("teams");

  const [newTeamName, setNewTeamName] = useState("");
  const [savingTeam, setSavingTeam] = useState(false);
  const [teamError, setTeamError] = useState("");

  const [viewingTeamId, setViewingTeamId] = useState("");
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const load = useCallback(() => {
    if (!cohortId) return;
    Promise.all([
      api.get<Cohort>(`/api/cohorts/${cohortId}`),
      api.get<Team[]>(`/api/cohorts/${cohortId}/teams`),
    ])
      .then(([c, t]) => { setCohort(c); setTeams(t); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [cohortId]);

  useEffect(() => { load(); }, [load]);

  const viewMembers = async (teamId: string) => {
    if (viewingTeamId === teamId) { setViewingTeamId(""); return; }
    setViewingTeamId(teamId);
    setMembersLoading(true);
    try {
      const m = await api.get<TeamMember[]>(`/api/teams/${teamId}/members`);
      setMembers(m);
    } catch {
      // Member loading is optional; keep the current panel state.
    }
    finally { setMembersLoading(false); }
  };

  const createTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim() || !cohortId) return;
    setSavingTeam(true); setTeamError("");
    try {
      await api.post(`/api/cohorts/${cohortId}/teams`, { name: newTeamName.trim() });
      setNewTeamName("");
      load();
    } catch (err) { setTeamError(err instanceof Error ? err.message : "Failed"); }
    finally { setSavingTeam(false); }
  };

  if (loading)
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-8 w-56" />
        </div>
        <Skeleton className="rounded-xl h-64" />
      </div>
    );
  if (error)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">{error}</div>
    );
  if (!cohort)
    return (
      <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700">Cohort not found</div>
    );

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: "teams", label: "Teams", icon: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" },
    { key: "invitations", label: "Invitations", icon: "M3 8l9-6 9 6M5 19h14a2 2 0 002-2V9H3v8a2 2 0 002 2z" },
  ];

  return (
    <div className="space-y-6 pb-8">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
            Cohorts &amp; Teams
          </p>
          <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
            {cohort.name}
          </h1>
          <p className="mt-1 text-[13px] text-text-muted">
            {cohort._count.teams} team{cohort._count.teams !== 1 ? "s" : ""} · {cohort._count.members} member{cohort._count.members !== 1 ? "s" : ""} · created {formatDate(cohort.createdAt)}
          </p>
        </div>
        <Link to="/teacher/cohorts">
          <Button size="sm" variant="outline" className="gap-1.5">
            <Icon path="M10 19l-6-6 6-6" size={12} />
            All cohorts
          </Button>
        </Link>
      </div>

      {/* ── Tabs ─────────────────────────────────────────────────────────── */}
      <div className="flex overflow-x-auto border-b border-border-light" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "flex items-center gap-1.5 px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px",
              tab === t.key
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-text-muted hover:text-text-primary hover:border-border-medium",
            )}
          >
            <Icon path={t.icon} size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "teams" && (
        <div className="space-y-5">

          {/* Create team */}
          <SectionCard>
            <CardHead
              title="Create team"
              subtitle="Add a new team within this cohort."
              badge={<Chip variant="brand">Teams</Chip>}
            />
            <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
              <form onSubmit={createTeam} className="flex gap-3 items-end flex-wrap">
                <div className="flex-1 min-w-[200px]">
                  <Input
                    label="Team name"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder="e.g. Team Alpha"
                    error={teamError}
                    required
                  />
                </div>
                <Button type="submit" disabled={savingTeam} className="min-w-[120px]">
                  {savingTeam ? "Creating…" : "Create Team"}
                </Button>
              </form>
            </div>
          </SectionCard>

          {/* Team list */}
          {teams.length === 0 ? (
            <SectionCard>
              <div className="flex flex-col items-center gap-2 py-14 text-center px-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full status-bg-sky">
                  <Icon path="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0" size={22} className="text-sky-600" />
                </div>
                <p className="text-[13px] font-semibold text-text-secondary">No teams yet</p>
                <p className="text-[11px] text-text-muted max-w-[300px]">Create a team to get started.</p>
              </div>
            </SectionCard>
          ) : (
            <div className="space-y-4">
              <p className="text-[11px] text-text-muted">
                {teams.length} team{teams.length !== 1 ? "s" : ""} · each team can have multiple student members and businesses.
              </p>
              {teams.map((team) => (
                <SectionCard key={team.id}>
                  <div className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-100">
                        <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={17} className="text-sky-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-text-primary truncate">{team.name}</p>
                        <p className="text-[11px] text-text-muted">
                          {team._count.members} member{team._count.members !== 1 ? "s" : ""} · {team._count.businesses} business{team._count.businesses !== 1 ? "es" : ""}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void viewMembers(team.id)}
                    >
                      {viewingTeamId === team.id ? "Hide Members" : "View Members"}
                    </Button>
                  </div>
                  {viewingTeamId === team.id && (
                    <div className="border-t border-border-light px-5 py-4 bg-surface-50 rounded-b-xl">
                      {membersLoading ? (
                        <div className="flex justify-center py-4"><Skeleton className="h-6 w-40" /></div>
                      ) : members.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-6 text-center">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-100">
                            <Icon path="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" size={16} className="text-text-muted" />
                          </div>
                          <p className="text-[12px] font-semibold text-text-secondary">No members yet</p>
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {members.map((m) => (
                            <li key={m.id} className="flex items-center justify-between gap-3 text-[12px]">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-text-primary truncate">{m.user.name}</span>
                                <span className="text-[11px] text-text-muted">@{m.user.username}</span>
                              </div>
                              <span className="text-[11px] text-text-muted shrink-0">Joined {formatDate(m.joinedAt)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </SectionCard>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "invitations" && (
        <SectionCard>
          <CardHead
            title="Roster-based student invitations"
            subtitle="Each invitation must be tied to an existing institution student record."
            badge={<Chip variant="brand">Invitations</Chip>}
          />
          <div className="border-t border-border-light px-5 py-4 text-sm text-text-secondary">
            Select an eligible student from the{" "}
            <Link to="/teacher/students" className="font-medium text-brand-700 underline">
              student roster
            </Link>{" "}
            to issue a single-use invitation.
          </div>
        </SectionCard>
      )}
    </div>
  );
}
