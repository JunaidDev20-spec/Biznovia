import type { PublicIconName } from "../../components/public/PublicIcons.tsx";

export interface PillarItem {
  icon: PublicIconName;
  title: string;
  description: string;
}

export interface WorkflowStep {
  number: string;
  role: string;
  title: string;
  description: string;
  actions: string[];
}

export interface HeroPreviewTab {
  id: "dashboard" | "business-plan" | "inventory" | "sales" | "reports";
  label: string;
  moduleTitle: string;
  subtitle: string;
  metrics: { label: string; hint: string }[];
  rowsTitle: string;
  rows: { label: string; status: string; tone: "mint" | "sage" | "cream" }[];
  /** Purely decorative structural bar heights (0-100) — zero numeric or financial claims. */
  chartBars?: { label: string; heightPct: number }[];
  chartNote?: string;
}

export interface FeatureItem {
  icon: PublicIconName;
  title: string;
  description: string;
  audience: string;
}

export interface AudienceBenefit {
  id: "institutions" | "teachers" | "students";
  icon: PublicIconName;
  label: string;
  title: string;
  summary: string;
  points: string[];
}

export interface ShowcaseView {
  id: "student" | "teacher" | "admin";
  tabLabel: string;
  workspaceLabel: string;
  title: string;
  description: string;
  highlights: string[];
  navItems: string[];
  metrics: { label: string; hint: string }[];
  queueTitle: string;
  queueItems: { label: string; status: string; tone: "mint" | "sage" | "cream" }[];
}

export interface DifferentiatorItem {
  icon: PublicIconName;
  title: string;
  description: string;
}

export const AUDIENCE_LABELS = [
  { label: "For Institutions", href: "#benefits" },
  { label: "For Teachers", href: "#benefits" },
  { label: "For Students", href: "#benefits" },
] as const;

export const ABOUT_PILLARS: PillarItem[] = [
  {
    icon: "layers",
    title: "Structured Programs",
    description:
      "Organize entrepreneurship inside academic years and enterprise programs with clear roles, cohorts, and milestones.",
  },
  {
    icon: "shieldCheck",
    title: "Supervised Workflows",
    description:
      "Every business plan, student venture, and transaction reversal moves through explicit educator review before taking effect.",
  },
  {
    icon: "lineChart",
    title: "Practical Literacy",
    description:
      "Students practice real pricing, inventory tracking, revenue, cost of goods sold, operating expenses, and net profit.",
  },
];

export const HOW_IT_WORKS_STEPS: WorkflowStep[] = [
  {
    number: "01",
    role: "Institution Admin",
    title: "Configure Year & Programs",
    description:
      "Set up the active academic year, launch enterprise programs, enroll participants, and assign supervising teachers.",
    actions: [
      "Define academic year start and end dates",
      "Create enterprise programs linked to the active year",
      "Assign supervising teachers and manage enrollments",
    ],
  },
  {
    number: "02",
    role: "Admin & Teacher",
    title: "Verify Consent & Form Teams",
    description:
      "Record and verify guardian consent, organize cohorts and teams, and issue invitations so students can join securely.",
    actions: [
      "Log guardian consent status, policy version, and verification method",
      "Organize student cohorts and team rosters",
      "Issue invitation-based access scoped to your school",
    ],
  },
  {
    number: "03",
    role: "Student & Teacher",
    title: "Plan & Approve Ventures",
    description:
      "Students submit structured business plans and register pop-up businesses. Teachers review, request changes, or approve.",
    actions: [
      "Submit product ideas, target customers, and cost estimates",
      "Receive structured teacher feedback and approval statuses",
      "Approve or reject business registrations before trading begins",
    ],
  },
  {
    number: "04",
    role: "Student & Oversight",
    title: "Operate, Record & Review",
    description:
      "Approved teams manage products, log sales and expenses, track live financial summaries, and submit reversal requests when corrections are needed.",
    actions: [
      "Maintain product catalog, pricing, and stock-in adjustments",
      "Record sales and operating expenses with duplicate-submission safeguards",
      "Review financial summary and govern corrections via reversal requests",
    ],
  },
];

export const HERO_PREVIEW_TABS: HeroPreviewTab[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    moduleTitle: "Student Dashboard",
    subtitle: "Business overview & readiness",
    metrics: [
      { label: "Revenue", hint: "Sales total (INR)" },
      { label: "COGS", hint: "Cost of goods sold" },
      { label: "Gross Profit", hint: "Revenue less COGS" },
      { label: "Net Profit", hint: "After expenses" },
    ],
    rowsTitle: "Workspace Readiness",
    rows: [
      { label: "Business Plan", status: "Submitted", tone: "sage" },
      { label: "Guardian Consent", status: "Verified", tone: "mint" },
      { label: "Business Registration", status: "Approved", tone: "mint" },
    ],
  },
  {
    id: "business-plan",
    label: "Business Plan",
    moduleTitle: "Business Plan",
    subtitle: "Structured proposal & review",
    metrics: [
      { label: "Est. Investment", hint: "Startup capital input" },
      { label: "Selling Price", hint: "Expected unit price" },
      { label: "Est. Cost", hint: "Expected cost input" },
      { label: "Exp. Revenue", hint: "Projected sales field" },
    ],
    rowsTitle: "Proposal Sections",
    rows: [
      { label: "Product or Service", status: "Included", tone: "mint" },
      { label: "Target Customers & Need", status: "Included", tone: "mint" },
      { label: "Teacher Review Queue", status: "Changes Req.", tone: "cream" },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    moduleTitle: "Products & Inventory",
    subtitle: "Catalog, pricing & stock-in",
    metrics: [
      { label: "Inventory Qty", hint: "Units on hand" },
      { label: "Inventory Value", hint: "Valuation (INR)" },
      { label: "Unit Pricing", hint: "Configured per item" },
      { label: "Stock-In", hint: "Tracked adjustments" },
    ],
    rowsTitle: "Inventory Controls",
    rows: [
      { label: "Product Catalog", status: "Approved Only", tone: "mint" },
      { label: "Stock Adjustment Log", status: "Recorded", tone: "sage" },
      { label: "Suspended Venture Lock", status: "Enforced", tone: "cream" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    moduleTitle: "Record a Sale",
    subtitle: "Protected transaction capture",
    metrics: [
      { label: "Sale Entry", hint: "Product & quantity" },
      { label: "Duplicate Guard", hint: "Idempotency key" },
      { label: "Stock Sync", hint: "Updates inventory" },
      { label: "Corrections", hint: "Reversal request" },
    ],
    rowsTitle: "Transaction Flow",
    rows: [
      { label: "Approval Status Check", status: "Required", tone: "mint" },
      { label: "Transaction Ledger", status: "Immutable", tone: "sage" },
      { label: "Teacher Reversal Review", status: "Supervised", tone: "cream" },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    moduleTitle: "Financial Summary",
    subtitle: "Structured P&L layout (INR)",
    metrics: [
      { label: "Revenue", hint: "Total recorded sales" },
      { label: "Operating Exp.", hint: "Recorded expenses" },
      { label: "Gross Profit", hint: "Revenue less COGS" },
      { label: "Net Profit", hint: "Summary result" },
    ],
    rowsTitle: "Summary Breakdown",
    rows: [
      { label: "Sales & Expense Counts", status: "Tracked", tone: "sage" },
      { label: "Inventory Valuation", status: "Synced", tone: "mint" },
    ],
    chartBars: [
      { label: "Rev", heightPct: 78 },
      { label: "COGS", heightPct: 44 },
      { label: "Gross", heightPct: 62 },
      { label: "OpEx", heightPct: 32 },
      { label: "Net", heightPct: 50 },
    ],
    chartNote: "Illustrative visual layout only — no live financial values",
  },
];

export const CORE_FEATURES: FeatureItem[] = [
  {
    icon: "building",
    title: "Academic Years & Programs",
    description:
      "Structure entrepreneurship across academic years with dedicated enterprise programs, teacher assignments, and participant enrollments.",
    audience: "Institution Admin",
  },
  {
    icon: "shieldCheck",
    title: "Guardian Consent Governance",
    description:
      "Record, verify, and track withdrawals for guardian consent using documented verification methods and a full event history.",
    audience: "Admin & Teacher",
  },
  {
    icon: "fileText",
    title: "Structured Business Plans",
    description:
      "Capture product ideas, target customers, value propositions, cost and revenue estimates, objectives, and team responsibilities through formal review.",
    audience: "Student & Teacher",
  },
  {
    icon: "clipboardCheck",
    title: "Cohorts, Teams & Approvals",
    description:
      "Organize student cohorts, invite members into teams, and approve, reject, or suspend student businesses from one oversight queue.",
    audience: "Teacher",
  },
  {
    icon: "package",
    title: "Products & Inventory",
    description:
      "Maintain product catalogs, stock-in adjustments, unit pricing, and inventory valuations tied directly to each approved student business.",
    audience: "Student",
  },
  {
    icon: "receipt",
    title: "Sales, Expenses & Ledger",
    description:
      "Log sales and operating expenses with idempotent safeguards, review immutable transaction history, and govern corrections through reversal requests.",
    audience: "Student & Teacher",
  },
];

export const AUDIENCE_BENEFITS: AudienceBenefit[] = [
  {
    id: "institutions",
    icon: "building",
    label: "For Institutions",
    title: "Institution-wide visibility and governance",
    summary:
      "Deliver entrepreneurship as a disciplined, school-run program rather than an ad-hoc classroom exercise.",
    points: [
      "Manage academic years, enterprise programs, and active enrollments",
      "Track guardian consent status from recorded to verified or withdrawn",
      "Monitor business plan and venture approval readiness in one overview",
      "Keep all data cleanly scoped to your institution",
    ],
  },
  {
    id: "teachers",
    icon: "graduationCap",
    label: "For Teachers",
    title: "Practical supervision without spreadsheet chaos",
    summary:
      "Guide student teams from initial pitch to daily operations with clear review queues and audit context.",
    points: [
      "Create cohorts, form student teams, and issue onboarding invitations",
      "Review business plans with structured feedback and approval statuses",
      "Approve or reject student business registrations before trading begins",
      "Evaluate transaction reversal requests to preserve accurate records",
    ],
  },
  {
    id: "students",
    icon: "users",
    label: "For Students",
    title: "Hands-on business operations in a safe space",
    summary:
      "Move beyond theory by building a real business plan, tracking inventory, and reading live financial results.",
    points: [
      "Draft and submit business plans with investment, cost, and price estimates",
      "Manage products, stock levels, sales, and operating expenses",
      "Understand revenue, COGS, gross profit, and net profit in INR",
      "Review transparent transaction history and request supervised corrections",
    ],
  },
];

export const SHOWCASE_VIEWS: ShowcaseView[] = [
  {
    id: "student",
    tabLabel: "Student Workspace",
    workspaceLabel: "Student Financial Workspace",
    title: "Run every step of a student venture in one place",
    description:
      "Students move naturally from drafting a business plan and confirming guardian consent to managing inventory, recording transactions, and reviewing live profit and loss.",
    highlights: [
      "Draft, submit, and revise business plans with teacher feedback",
      "Track products, stock levels, sales, and operating expenses",
      "Read live Revenue, COGS, Gross Profit, Net Profit, and Inventory Value",
      "Submit formal reversal requests instead of silently deleting entries",
    ],
    navItems: [
      "Dashboard",
      "Business Plan",
      "Guardian Consent",
      "Products & Inventory",
      "Record a Sale",
      "Record an Expense",
      "Financial Summary",
      "Transaction History",
    ],
    metrics: [
      { label: "Revenue", hint: "Sales total (INR)" },
      { label: "COGS", hint: "Cost of goods sold" },
      { label: "Gross Profit", hint: "Revenue less COGS" },
      { label: "Net Profit", hint: "After expenses" },
    ],
    queueTitle: "Recent Workspace Workflow",
    queueItems: [
      { label: "Business Plan Status", status: "Submitted", tone: "sage" },
      { label: "Guardian Consent", status: "Verified", tone: "mint" },
      { label: "Business Registration", status: "Approved", tone: "mint" },
    ],
  },
  {
    id: "teacher",
    tabLabel: "Teacher Oversight",
    workspaceLabel: "Teacher Oversight Workspace",
    title: "Supervise cohorts, approvals, and financial integrity",
    description:
      "Teachers stay informed across assigned programs with dedicated queues for business plan feedback, venture approvals, and transaction reversal reviews.",
    highlights: [
      "Organize cohorts, teams, and student invitation links",
      "Review submitted plans and request changes when needed",
      "Inspect student businesses, products, and ledgers in detail",
      "Approve or reject reversal requests with clear audit notes",
    ],
    navItems: [
      "Overview",
      "My Programs",
      "Business Plans",
      "Cohorts & Teams",
      "Business Approvals",
      "Reversal Requests",
    ],
    metrics: [
      { label: "Cohorts", hint: "Active class groups" },
      { label: "Teams", hint: "Student ventures" },
      { label: "Plan Reviews", hint: "Awaiting feedback" },
      { label: "Approvals", hint: "Pending businesses" },
    ],
    queueTitle: "Review Queues",
    queueItems: [
      { label: "Business Plan Review", status: "Changes Requested", tone: "cream" },
      { label: "Business Registration", status: "Pending Approval", tone: "sage" },
      { label: "Transaction Reversal", status: "Awaiting Review", tone: "cream" },
    ],
  },
  {
    id: "admin",
    tabLabel: "Institution Admin",
    workspaceLabel: "Institution Overview",
    title: "Govern entrepreneurship across your academic year",
    description:
      "Institution administrators configure academic structure, oversee enterprise programs, monitor guardian consent verification, and track proposal readiness.",
    highlights: [
      "Configure active academic years and enterprise programs",
      "Assign teachers and monitor active student enrollments",
      "Oversee guardian consent lifecycle and verification records",
      "Review business plan pipelines across all school programs",
    ],
    navItems: [
      "Overview",
      "Academic Years",
      "Enterprise Programs",
      "Business Plans",
      "Guardian Consent",
    ],
    metrics: [
      { label: "Academic Year", hint: "Active cycle" },
      { label: "Programs", hint: "Enterprise tracks" },
      { label: "Consents", hint: "Verification status" },
      { label: "Proposals", hint: "Plan pipeline" },
    ],
    queueTitle: "Institution Readiness",
    queueItems: [
      { label: "Academic Year Setup", status: "Active", tone: "mint" },
      { label: "Guardian Consent Log", status: "Tracked", tone: "sage" },
      { label: "Enterprise Programs", status: "Configured", tone: "mint" },
    ],
  },
];

export const WHY_BIZNOVIA_ITEMS: DifferentiatorItem[] = [
  {
    icon: "shieldCheck",
    title: "Supervision Built Into Every Step",
    description:
      "Students cannot bypass educator review. Plans and business registrations move through structured approval states before operations begin.",
  },
  {
    icon: "lock",
    title: "Verifiable Guardian Consent",
    description:
      "Each consent record captures its status, policy version, verification method, and event timeline so schools maintain clear accountability.",
  },
  {
    icon: "lineChart",
    title: "Real Financial Accounting Concepts",
    description:
      "Rather than toy points, students work with real business accounting terms: revenue, COGS, gross profit, operating expenses, inventory value, and net profit.",
  },
  {
    icon: "rotateCcw",
    title: "Protected Ledger & Reversal Controls",
    description:
      "Financial submissions use idempotency safeguards to prevent duplicates, and post-entry corrections follow a transparent reversal request workflow.",
  },
];

export const ONBOARDING_STEPS = [
  {
    title: "Institution setup",
    description:
      "A participating school sets up its academic year, enterprise programs, and institution administrator account.",
  },
  {
    title: "Teacher assignment",
    description:
      "Supervising teachers are assigned to programs to organize cohorts, form teams, and guide reviews.",
  },
  {
    title: "Invitation-based student access",
    description:
      "Students register securely using teacher-issued invitations, keeping every account scoped to its school.",
  },
] as const;
