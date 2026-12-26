import { useEffect, useState } from "react";
import { api } from "../../lib/api.ts";
import { formatDate, formatPaise } from "../../lib/format.ts";
import {
  PageHeader, Card, CardHeader, Badge, Spinner, ErrorBanner, EmptyState, Th, Td, Tr, Section, StatCard, Icon, Button,
} from "../../components/ui.tsx";

interface Plan {
  id: string;
  name: string;
  status: "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";
  submittedAt: string | null;
  reviewedAt: string | null;
  feedback: string | null;
  program: { id: string; name: string };
  student: { id: string; name: string; username: string };
  reviewedBy: { name: string } | null;
  business: { id: string; name: string; status: string } | null;
  estimatedInvestmentPaise: number | null;
  expectedRevenuePaise: number | null;
  description: string | null;
  productOrService: string;
  targetCustomers: string;
  problemNeed: string;
  valueProposition: string;
  expectedSellingPricePaise: number | null;
  estimatedCostPaise: number | null;
  objectives: string;
  teamResponsibilities: string;
}

function statusConfig(status: string) {
  const configs: Record<string, { color: "green" | "yellow" | "red" | "slate" | "blue"; label: string }> = {
    APPROVED: { color: "green", label: "Approved" },
    SUBMITTED: { color: "blue", label: "Submitted" },
    CHANGES_REQUESTED: { color: "red", label: "Changes Requested" },
    REJECTED: { color: "red", label: "Rejected" },
    DRAFT: { color: "slate", label: "Draft" },
  };
  return configs[status] || { color: "slate" as const, label: status };
}

export default function AdminProposals() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);

  useEffect(() => {
    api.get<Plan[]>("/api/business-plans")
      .then(setPlans)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner className="mt-20" size="lg" />;
  if (error) return <ErrorBanner message={error} />;

  const stats = {
    total: plans.length,
    submitted: plans.filter((p) => p.status === "SUBMITTED").length,
    approved: plans.filter((p) => p.status === "APPROVED").length,
    rejected: plans.filter((p) => p.status === "REJECTED" || p.status === "CHANGES_REQUESTED").length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business plans"
        description="Institutional oversight of all submitted student business proposals."
        action={
          <div className="flex items-center gap-2 flex-wrap sm:nowrap">
            <Badge color="brand" variant="dot">{stats.submitted} pending</Badge>
          </div>
        }
      />

      <Section title="Overview" description={`${stats.total} plan${stats.total !== 1 ? "s" : ""} tracked across all programs.`} className="mb-6">
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Total plans" value={stats.total} icon={<Icon path="file" size={18} className="ml-3" />} />
          <StatCard label="Under review" value={stats.submitted} color="text-sky-600" icon={<Icon path="clock" size={18} className="ml-3" />} />
          <StatCard label="Approved" value={stats.approved} color="text-success-600" icon={<Icon path="check" size={18} className="ml-3" />} />
          <StatCard label="Rejected / changes" value={stats.rejected} color="text-danger-600" icon={<Icon path="x" size={18} className="ml-3" />} />
        </div>
      </Section>

      {plans.length === 0 ? (
        <EmptyState
          title="No business plans"
          description="Plans appear here after students submit them for review."
          size="compact"
        />
      ) : (
        <Section title="Institution-wide plans" description={`${plans.length} plan${plans.length !== 1 ? "s" : ""} visible across this institution. Reviews remain teacher-led.`}>
          <Card>
            <CardHeader title={`${plans.length} plan${plans.length !== 1 ? "s" : ""}`} />
            <div className="overflow-x-auto">
              <table className="w-full text-table">
                <thead>
                  <tr>
                    <Th>Business</Th>
                    <Th>Program</Th>
                    <Th>Student</Th>
                    <Th>Status</Th>
                    <Th align="right">Submitted</Th>
                    <Th align="right">Reviewed by</Th>
                    <Th align="right">Financials</Th>
                    <Th align="right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map((plan) => {
                    const config = statusConfig(plan.status);
                    return (
                      <Tr key={plan.id} hover>
                        <Td>
                          <span className="font-medium text-text-primary truncate max-w-xs">{plan.name}</span>
                          {plan.estimatedInvestmentPaise != null && (
                            <div className="text-[11px] text-text-muted">{formatPaise(plan.estimatedInvestmentPaise)} investment</div>
                          )}
                        </Td>
                        <Td>{plan.program.name}</Td>
                        <Td>
                          <span className="font-medium text-text-primary">{plan.student.name}</span>
                          <div className="text-[11px] text-text-muted">@{plan.student.username}</div>
                        </Td>
                        <Td><Badge color={config.color} variant="dot">{config.label}</Badge></Td>
                        <Td align="right">{plan.submittedAt ? formatDate(plan.submittedAt) : "—"}</Td>
                        <Td align="right" className="text-text-secondary">{plan.reviewedBy?.name ?? "—"}</Td>
                        <Td align="right" className="text-table font-tabular">
                          {plan.expectedRevenuePaise != null ? formatPaise(plan.expectedRevenuePaise) : "—"}
                        </Td>
                        <Td align="right">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-expanded={selectedPlan?.id === plan.id}
                            onClick={() => setSelectedPlan((current) => current?.id === plan.id ? null : plan)}
                          >
                            {selectedPlan?.id === plan.id ? "Hide" : "View"}
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          {selectedPlan && (
            <Card className="mt-4 p-5" aria-live="polite">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-text-primary">{selectedPlan.name}</h3>
                  <p className="mt-1 text-xs text-text-muted">
                    {selectedPlan.student.name} · {selectedPlan.program.name} · {statusConfig(selectedPlan.status).label}
                  </p>
                </div>
                <Badge color="slate">Administrative view only</Badge>
              </div>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-text-muted">Description</dt><dd className="mt-1">{selectedPlan.description || "—"}</dd></div>
                <div><dt className="text-text-muted">Product or service</dt><dd className="mt-1">{selectedPlan.productOrService}</dd></div>
                <div><dt className="text-text-muted">Target customers</dt><dd className="mt-1">{selectedPlan.targetCustomers}</dd></div>
                <div><dt className="text-text-muted">Problem or need</dt><dd className="mt-1">{selectedPlan.problemNeed}</dd></div>
                <div><dt className="text-text-muted">Value proposition</dt><dd className="mt-1">{selectedPlan.valueProposition}</dd></div>
                <div><dt className="text-text-muted">Objectives</dt><dd className="mt-1">{selectedPlan.objectives}</dd></div>
                <div><dt className="text-text-muted">Team responsibilities</dt><dd className="mt-1">{selectedPlan.teamResponsibilities}</dd></div>
                <div>
                  <dt className="text-text-muted">Price / cost / revenue</dt>
                  <dd className="mt-1">
                    {selectedPlan.expectedSellingPricePaise != null ? formatPaise(selectedPlan.expectedSellingPricePaise) : "—"}
                    {" / "}
                    {selectedPlan.estimatedCostPaise != null ? formatPaise(selectedPlan.estimatedCostPaise) : "—"}
                    {" / "}
                    {selectedPlan.expectedRevenuePaise != null ? formatPaise(selectedPlan.expectedRevenuePaise) : "—"}
                  </dd>
                </div>
                {selectedPlan.feedback && (
                  <div className="sm:col-span-2"><dt className="text-text-muted">Teacher feedback</dt><dd className="mt-1">{selectedPlan.feedback}</dd></div>
                )}
              </dl>
              <p className="mt-4 border-t border-border-light pt-3 text-xs text-text-muted">
                Institution administrators can inspect plans; assigned teachers retain review and decision permissions.
              </p>
            </Card>
          )}
        </Section>
      )}
    </div>
  );
}
