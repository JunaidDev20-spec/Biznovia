import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StudentCohortsTeams from "./CohortsTeams.tsx";

const { mockGet } = vi.hoisted(() => ({
  mockGet: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet },
}));

describe("StudentCohortsTeams", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("shows optional empty state with links to Explore Programs and My Ideas when not in a cohort/team", async () => {
    mockGet.mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <StudentCohortsTeams />
      </MemoryRouter>,
    );

    expect(await screen.findByText("No cohort or team assigned yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore Programs" })).toHaveAttribute("href", "/student/programs");
    expect(screen.getByRole("link", { name: "My Ideas" })).toHaveAttribute("href", "/student/ideas");
  });

  it("renders assigned cohort, team, program association, and team members", async () => {
    mockGet.mockResolvedValueOnce([
      {
        teamId: "team-1",
        cohortId: "cohort-1",
        joinedAt: "2026-03-01T00:00:00.000Z",
        team: {
          id: "team-1",
          name: "Team Solar",
          cohort: {
            id: "cohort-1",
            name: "Robotics Fall Cohort",
            startDate: null,
            endDate: null,
            program: { id: "prog-1", name: "Robotics & Venture Track", status: "ACTIVE" },
          },
          members: [
            { id: "m1", joinedAt: "2026-03-01T00:00:00.000Z", user: { id: "u1", name: "Asha Rao", username: "asha" } },
            { id: "m2", joinedAt: "2026-03-01T00:00:00.000Z", user: { id: "u2", name: "Ravi Kumar", username: "ravi" } },
          ],
          _count: { members: 2, businesses: 0 },
        },
      },
    ]);

    render(
      <MemoryRouter>
        <StudentCohortsTeams />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Team Solar")).toBeInTheDocument();
    expect(screen.getByText(/Robotics Fall Cohort/)).toBeInTheDocument();
    expect(screen.getByText(/Robotics & Venture Track/)).toBeInTheDocument();
    expect(screen.getByText("Asha Rao")).toBeInTheDocument();
    expect(screen.getByText("Ravi Kumar")).toBeInTheDocument();
  });
});
