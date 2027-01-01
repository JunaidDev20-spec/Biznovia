import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TeacherCohorts from "./Cohorts";
import { api } from "../../lib/api.ts";

vi.mock("../../lib/api.ts", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const cohort = (id: string, name: string, teams: number, members: number) => ({
  id,
  name,
  createdAt: "2026-12-30T00:00:00.000Z",
  _count: { teams, members },
});

function renderCohorts() {
  return render(<MemoryRouter><TeacherCohorts /></MemoryRouter>);
}

describe("TeacherCohorts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders multiple cohorts and the correct aggregate statistics", async () => {
    vi.mocked(api.get).mockResolvedValue([
      cohort("cohort-1", "Cohort Alpha", 2, 3),
      cohort("cohort-2", "Cohort Beta", 1, 0),
    ]);

    renderCohorts();

    expect(await screen.findByText("Cohort Alpha")).toBeInTheDocument();
    expect(screen.getByText("Cohort Beta")).toBeInTheDocument();
    expect(screen.getByText("3 students across 3 teams")).toBeInTheDocument();

    const alphaRow = screen.getByRole("row", { name: /Cohort Alpha/ });
    expect(within(alphaRow).getByText("2")).toBeInTheDocument();
    expect(within(alphaRow).getByText("3")).toBeInTheDocument();
  });

  it("renders zero counts without omitting cohorts from totals", async () => {
    vi.mocked(api.get).mockResolvedValue([
      cohort("cohort-empty", "Empty Cohort", 0, 0),
      cohort("cohort-active", "Active Cohort", 1, 2),
    ]);

    renderCohorts();

    expect(await screen.findByText("2 students across 1 team")).toBeInTheDocument();
    const emptyRow = screen.getByRole("row", { name: /Empty Cohort/ });
    expect(within(emptyRow).getAllByText("0")).toHaveLength(2);
  });

  it("renders the empty state and zero aggregate statistics", async () => {
    vi.mocked(api.get).mockResolvedValue([]);

    renderCohorts();

    expect(await screen.findByText("No cohorts yet")).toBeInTheDocument();
    expect(screen.getByText("Teams").parentElement).toHaveTextContent("0");
    expect(screen.getByText("Students").parentElement).toHaveTextContent("0");
  });

  it("shows a clear error without presenting malformed data as an empty roster or zero statistics", async () => {
    vi.mocked(api.get).mockResolvedValue([{
      id: "cohort-bad",
      name: "Malformed Cohort",
      createdAt: "2026-12-30T00:00:00.000Z",
    }]);

    renderCohorts();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid cohort response: cohort 1 is missing required fields or counts",
    );
    expect(screen.queryByText("Malformed Cohort")).not.toBeInTheDocument();
    expect(screen.queryByText("No cohorts yet")).not.toBeInTheDocument();
    expect(screen.getByText("Teams").parentElement).toHaveTextContent("—");
    expect(screen.getByText("Students").parentElement).toHaveTextContent("—");
  });
});
