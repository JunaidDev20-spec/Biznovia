import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ExplorePrograms from "./ExplorePrograms.tsx";

const { mockGet, mockPost } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost },
}));

describe("ExplorePrograms", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it("displays published programs with objectives and eligibility and allows selection", async () => {
    const baseProgram = {
      id: "prog-1",
      name: "Innovation & Startup",
      description: "Build real-world ventures.",
      objectives: "Prototype and pitch a venture.",
      eligibility: "Grades 9-12",
      participationRules: null,
      schoolPolicy: null,
      requireGuardianConsent: false,
      startDate: "2026-02-01T00:00:00.000Z",
      endDate: "2026-11-30T00:00:00.000Z",
      status: "ACTIVE",
      academicYear: { id: "year-1", name: "2026-2027", status: "ACTIVE" },
      _count: { enrollments: 0 },
      enrollment: null,
      isSelected: false,
    };

    mockGet
      .mockResolvedValueOnce([baseProgram])
      .mockResolvedValueOnce([{ ...baseProgram, isSelected: true, enrollment: { id: "enr-1", status: "ACTIVE", enrolledAt: "2026-02-02" } }]);
    mockPost.mockResolvedValueOnce({ id: "enr-1", status: "ACTIVE" });

    render(
      <MemoryRouter>
        <ExplorePrograms />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Innovation & Startup")).toBeInTheDocument();
    expect(screen.getByText("Prototype and pitch a venture.")).toBeInTheDocument();
    expect(screen.getByText(/Grades 9-12/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Select Program" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith("/api/students/programs/prog-1/select");
    });

    expect(await screen.findByText(/You have selected "Innovation & Startup"/)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Submit Idea/i })).toBeInTheDocument();
  });

  it("renders an empty state when no published programs exist", async () => {
    mockGet.mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <ExplorePrograms />
      </MemoryRouter>,
    );

    expect(await screen.findByText("No published programs available")).toBeInTheDocument();
  });
});
