import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TeacherIdeaSubmissions from "./IdeaSubmissions.tsx";

const { mockGet, mockPost } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost },
}));

describe("TeacherIdeaSubmissions", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it("renders queue, filters, idea details, and submits approval decision", async () => {
    const idea1 = {
      id: "idea-1",
      programId: "prog-1",
      title: "Solar Micro-Irrigation",
      problemStatement: "Manual irrigation wastes water.",
      proposedSolution: "Solar moisture valves.",
      innovationDescription: "Low-power LoRa telemetry.",
      expectedImpact: "30% water savings.",
      supportingInfo: "Pilot BOM Rs 950.",
      status: "SUBMITTED",
      submittedAt: "2026-03-01T00:00:00.000Z",
      reviewedAt: null,
      feedback: null,
      updatedAt: "2026-03-01T00:00:00.000Z",
      program: { id: "prog-1", name: "CleanTech Venture", status: "ACTIVE", academicYear: { id: "y1", name: "2026" } },
      student: {
        id: "stu-1",
        name: "Asha Rao",
        username: "asha",
        institutionStudent: { studentCode: "STU-101", classGrade: "11", section: "A" },
      },
      reviewedBy: null,
      reviewHistory: [],
    };

    const approvedIdea1 = { ...idea1, status: "APPROVED", reviewedAt: "2026-03-02T00:00:00.000Z" };

    let callCount = 0;
    mockGet.mockImplementation((path: string) => {
      if (path === "/api/ideas") {
        callCount += 1;
        return Promise.resolve(callCount === 1 ? [idea1] : [approvedIdea1]);
      }
      if (path === "/api/programs") {
        return Promise.resolve([{ id: "prog-1", name: "CleanTech Venture" }]);
      }
      return Promise.reject(new Error(`Unexpected ${path}`));
    });
    mockPost.mockResolvedValueOnce(approvedIdea1);

    render(
      <MemoryRouter>
        <TeacherIdeaSubmissions />
      </MemoryRouter>,
    );

    expect((await screen.findAllByText("Solar Micro-Irrigation")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Manual irrigation wastes water./)).toBeInTheDocument();
    expect(screen.getAllByText(/STU-101/).length).toBeGreaterThanOrEqual(1);

    // Reject without feedback shows validation error
    fireEvent.click(screen.getByRole("button", { name: "Reject Idea" }));
    expect(await screen.findByText(/Please provide meaningful feedback/i)).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    // Approve idea
    fireEvent.click(screen.getByRole("button", { name: "Approve Idea" }));
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith("/api/ideas/idea-1/review", {
        decision: "APPROVE",
      });
    });
    expect(await screen.findByText(/"Solar Micro-Irrigation" has been approved./)).toBeInTheDocument();
  });
});
