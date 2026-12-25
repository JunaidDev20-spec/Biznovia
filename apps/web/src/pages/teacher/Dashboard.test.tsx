import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TeacherDashboard from "./Dashboard.tsx";
import { api, ApiError } from "../../lib/api.ts";

vi.mock("../../lib/api.ts", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api.ts")>("../../lib/api.ts");
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn() },
  };
});

const pendingBusinesses = [
  {
    id: "biz-1",
    name: "Green Snacks",
    status: "PENDING",
    createdAt: "2026-12-01T10:00:00.000Z",
    team: { name: "Alpha", cohort: { name: "2026 Cohort" } },
  },
];

const assignedPrograms = [
  {
    id: "prog-1",
    name: "Young Entrepreneurs 2026",
    status: "ACTIVE",
    academicYear: { name: "2026-2027" },
    _count: { enrollments: 4, businessPlans: 2 },
  },
];

function renderDashboard() {
  return render(
    <MemoryRouter>
      <TeacherDashboard />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(api.get).mockReset();
});

describe("TeacherDashboard", () => {
  it("renders selector-only cohorts alongside assigned programs and team data", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.resolve([{ id: "cohort-1", name: "Cohort Alpha" }]);
      }
      if (path === "/api/teacher/businesses/pending") {
        return Promise.resolve(pendingBusinesses);
      }
      if (path === "/api/programs") {
        return Promise.resolve(assignedPrograms);
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Cohort Alpha")).toBeInTheDocument();
    expect(screen.getByText("Green Snacks")).toBeInTheDocument();
    expect(screen.getByText("Young Entrepreneurs 2026")).toBeInTheDocument();
    expect(screen.getByText("Membership totals are not included in the teacher view")).toBeInTheDocument();
  });

  it("renders empty cohort, team, and program collections without crashing", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") return Promise.resolve([]);
      if (path === "/api/teacher/businesses/pending") return Promise.resolve([]);
      if (path === "/api/programs") return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("No cohorts to show yet")).toBeInTheDocument();
  });

  it("renders cohort selector data when the teacher has no assigned teams or programs", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.resolve([{ id: "cohort-1", name: "Available Cohort" }]);
      }
      if (path === "/api/teacher/businesses/pending") return Promise.resolve([]);
      if (path === "/api/programs") return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Available Cohort")).toBeInTheDocument();
    expect(screen.getByText("Your review queue is empty")).toBeInTheDocument();
    expect(screen.getByText("No assigned programs to show")).toBeInTheDocument();
  });

  it("surfaces malformed cohort responses instead of crashing the dashboard", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.resolve({ cohorts: [{ id: "cohort-1" }] });
      }
      if (path === "/api/teacher/businesses/pending") {
        return Promise.resolve(pendingBusinesses);
      }
      if (path === "/api/programs") {
        return Promise.resolve(assignedPrograms);
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Invalid cohort response: expected a list")).toBeInTheDocument();
    expect(screen.getByText("Green Snacks")).toBeInTheDocument();
  });

  it("loads pending businesses and assigned programs even when /api/cohorts returns 403", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.reject(new ApiError(403, "Insufficient permissions"));
      }
      if (path === "/api/teacher/businesses/pending") {
        return Promise.resolve(pendingBusinesses);
      }
      if (path === "/api/programs") {
        return Promise.resolve(assignedPrograms);
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Green Snacks")).toBeInTheDocument();
    expect(screen.getByText("Young Entrepreneurs 2026")).toBeInTheDocument();
    expect(screen.getByText("Cohort management is currently admin-only")).toBeInTheDocument();
    expect(screen.queryByText("Insufficient permissions")).not.toBeInTheDocument();
  });

  it("surfaces non-403 cohort errors inside the Cohorts & Teams card without blocking dashboard data", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.reject(new ApiError(500, "Cohort service unavailable"));
      }
      if (path === "/api/teacher/businesses/pending") {
        return Promise.resolve(pendingBusinesses);
      }
      if (path === "/api/programs") {
        return Promise.resolve(assignedPrograms);
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Green Snacks")).toBeInTheDocument();
    expect(screen.getByText("Young Entrepreneurs 2026")).toBeInTheDocument();
    expect(screen.getByText("Cohort service unavailable")).toBeInTheDocument();
  });

  it("does not silently swallow errors from critical dashboard endpoints", async () => {
    vi.mocked(api.get).mockImplementation((path: string) => {
      if (path === "/api/cohorts") {
        return Promise.reject(new ApiError(403, "Insufficient permissions"));
      }
      if (path === "/api/teacher/businesses/pending") {
        return Promise.reject(new ApiError(500, "Pending approvals unavailable"));
      }
      if (path === "/api/programs") {
        return Promise.resolve(assignedPrograms);
      }
      return Promise.reject(new Error(`Unexpected GET ${path}`));
    });

    renderDashboard();

    expect(await screen.findByText("Pending approvals unavailable")).toBeInTheDocument();
  });
});
