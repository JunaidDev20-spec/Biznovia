import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MyIdeas from "./MyIdeas.tsx";

const { mockGet, mockPost, mockPatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPatch: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost, patch: mockPatch },
}));

describe("MyIdeas", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
  });

  it("prompts student to select a program when none are selected", async () => {
    mockGet.mockImplementation((path: string) => {
      if (path === "/api/students/programs") {
        return Promise.resolve([{ id: "p1", name: "Unselected", academicYear: { id: "y1", name: "2026" }, isSelected: false }]);
      }
      if (path === "/api/students/ideas") return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected ${path}`));
    });

    render(
      <MemoryRouter>
        <MyIdeas />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Select a program before submitting an idea")).toBeInTheDocument();
  });

  it("submits a new idea and renders submission status without self-approval controls", async () => {
    const selectedProgram = {
      id: "prog-1",
      name: "Innovation & Startup",
      academicYear: { id: "y1", name: "2026-2027" },
      isSelected: true,
    };
    const submittedIdea = {
      id: "idea-1",
      programId: "prog-1",
      title: "Smart Agricultural Monitoring Device",
      problemStatement: "Farmers lack soil data.",
      proposedSolution: "Solar IoT sensor.",
      innovationDescription: "LoRa telemetry.",
      expectedImpact: "Saves 25% water.",
      supportingInfo: null,
      status: "SUBMITTED",
      submittedAt: "2026-02-10T00:00:00.000Z",
      feedback: null,
      updatedAt: "2026-02-10T00:00:00.000Z",
      program: { id: "prog-1", name: "Innovation & Startup", status: "ACTIVE", academicYear: { id: "y1", name: "2026-2027" } },
    };

    let callCount = 0;
    mockGet.mockImplementation((path: string) => {
      if (path === "/api/students/programs") return Promise.resolve([selectedProgram]);
      if (path === "/api/students/ideas") {
        callCount += 1;
        return Promise.resolve(callCount === 1 ? [] : [submittedIdea]);
      }
      return Promise.reject(new Error(`Unexpected ${path}`));
    });
    mockPost
      .mockResolvedValueOnce({ ...submittedIdea, status: "DRAFT" })
      .mockResolvedValueOnce(submittedIdea);

    render(
      <MemoryRouter>
        <MyIdeas />
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByPlaceholderText(/Smart Agricultural Monitoring Device/i), {
      target: { value: "Smart Agricultural Monitoring Device" },
    });
    fireEvent.change(screen.getByPlaceholderText(/What real-world problem are you solving/i), {
      target: { value: "Farmers lack soil data." },
    });
    fireEvent.change(screen.getByPlaceholderText(/How does your idea solve this problem/i), {
      target: { value: "Solar IoT sensor." },
    });
    fireEvent.change(screen.getByPlaceholderText(/Describe what makes your innovation unique/i), {
      target: { value: "LoRa telemetry." },
    });
    fireEvent.change(screen.getByPlaceholderText(/Who benefits and what measurable outcome/i), {
      target: { value: "Saves 25% water." },
    });

    fireEvent.click(screen.getByRole("button", { name: "Submit Idea" }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith("/api/students/ideas", {
        programId: "prog-1",
        title: "Smart Agricultural Monitoring Device",
        problemStatement: "Farmers lack soil data.",
        proposedSolution: "Solar IoT sensor.",
        innovationDescription: "LoRa telemetry.",
        expectedImpact: "Saves 25% water.",
        supportingInfo: undefined,
      });
    });

    expect(mockPost).toHaveBeenCalledWith("/api/students/ideas/idea-1/submit");
    expect(await screen.findByText("Smart Agricultural Monitoring Device")).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
  });

  it("shows teacher feedback on revision-requested ideas and business-plan link on approved ideas", async () => {
    const selectedProgram = {
      id: "prog-1",
      name: "Innovation & Startup",
      academicYear: { id: "y1", name: "2026-2027" },
      isSelected: true,
    };
    const ideas = [
      {
        id: "idea-rev",
        programId: "prog-1",
        title: "Eco Packaging",
        problemStatement: "Plastic waste",
        proposedSolution: "Mycelium boxes",
        innovationDescription: "Biodegradable",
        expectedImpact: "Less plastic",
        supportingInfo: null,
        status: "REVISION_REQUESTED",
        submittedAt: "2026-02-10T00:00:00.000Z",
        feedback: "Clarify unit cost.",
        updatedAt: "2026-02-11T00:00:00.000Z",
        program: { id: "prog-1", name: "Innovation & Startup", status: "ACTIVE", academicYear: { id: "y1", name: "2026-2027" } },
      },
      {
        id: "idea-app",
        programId: "prog-1",
        title: "Smart Water Sensor",
        problemStatement: "Water leaks",
        proposedSolution: "Ultrasonic meter",
        innovationDescription: "LoRa alerts",
        expectedImpact: "Saves water",
        supportingInfo: null,
        status: "APPROVED",
        submittedAt: "2026-02-08T00:00:00.000Z",
        feedback: "Strong proposal.",
        updatedAt: "2026-02-09T00:00:00.000Z",
        program: { id: "prog-1", name: "Innovation & Startup", status: "ACTIVE", academicYear: { id: "y1", name: "2026-2027" } },
        businessPlan: null,
      },
    ];

    mockGet.mockImplementation((path: string) => {
      if (path === "/api/students/programs") return Promise.resolve([selectedProgram]);
      if (path === "/api/students/ideas") return Promise.resolve(ideas);
      return Promise.reject(new Error(`Unexpected ${path}`));
    });

    render(
      <MemoryRouter>
        <MyIdeas />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Clarify unit cost.")).toBeInTheDocument();
    expect(screen.getByText(/Eligible for business-plan development/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Start Business Plan" });
    expect(link).toHaveAttribute("href", "/student/business-plan?programId=prog-1&ideaId=idea-app");
  });
});
