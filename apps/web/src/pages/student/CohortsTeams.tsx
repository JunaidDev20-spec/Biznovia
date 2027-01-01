import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api.ts";
import { formatDate } from "../../lib/format.ts";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Skeleton,
} from "../../components/ui.tsx";

interface TeamMemberInfo {
  id: string;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    username: string;
  };
}

interface StudentTeamMembership {
  teamId: string;
  cohortId: string;
  joinedAt: string;
  team: {
    id: string;
    name: string;
    cohort: {
      id: string;
      name: string;
      startDate: string | null;
      endDate: string | null;
      program: {
        id: string;
        name: string;
        status: string;
      } | null;
    };
    members: TeamMemberInfo[];
    _count: { members: number; businesses: number };
  };
}

export default function StudentCohortsTeams() {
  const [memberships, setMemberships] = useState<StudentTeamMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<StudentTeamMembership[]>("/api/students/cohorts")
      .then(setMemberships)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 pb-8">
        <div className="space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-8 w-52" />
        </div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted mb-1.5">
          Collaboration &amp; Support
        </p>
        <h1 className="text-[26px] font-bold text-text-primary leading-tight tracking-tight">
          Cohorts &amp; Teams
        </h1>
        <p className="mt-1 text-[13px] text-text-muted">
          View any cohort or team you have been placed in. Joining a cohort or team is optional and never blocks you from exploring programs, submitting ideas, or developing business plans.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      {memberships.length === 0 ? (
        <div className="rounded-xl border border-border-light bg-surface shadow-xs">
          <EmptyState
            title="No cohort or team assigned yet"
            description="You can still independently explore programs, submit your own ideas, and start business plans from approved ideas."
            action={
              <div className="flex flex-wrap gap-2 justify-center">
                <Link to="/student/programs">
                  <Button variant="primary" size="sm">Explore Programs</Button>
                </Link>
                <Link to="/student/ideas">
                  <Button variant="outline" size="sm">My Ideas</Button>
                </Link>
              </div>
            }
          />
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {memberships.map((m) => (
            <div
              key={m.teamId}
              className="rounded-xl border border-border-light bg-surface p-5 shadow-xs space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
                    Cohort: {m.team.cohort.name}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-text-primary">{m.team.name}</h2>
                  {m.team.cohort.program ? (
                    <p className="mt-1 text-xs text-brand-700 font-medium">
                      Program: {m.team.cohort.program.name}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-text-muted">Institution Cohort</p>
                  )}
                </div>
                <Badge color="green" variant="dot">
                  {m.team._count.members} member{m.team._count.members !== 1 ? "s" : ""}
                </Badge>
              </div>

              {(m.team.cohort.startDate || m.team.cohort.endDate) && (
                <p className="text-xs text-text-muted">
                  {m.team.cohort.startDate ? formatDate(m.team.cohort.startDate) : "—"}
                  {" – "}
                  {m.team.cohort.endDate ? formatDate(m.team.cohort.endDate) : "—"}
                </p>
              )}

              <div className="border-t border-border-light pt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  Team Members
                </p>
                <ul className="divide-y divide-border-light">
                  {m.team.members.map((member) => (
                    <li key={member.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="font-medium text-text-primary">{member.user.name}</span>
                      <span className="text-xs text-text-muted">@{member.user.username}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
