import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TeacherPrograms from "./Programs.tsx";

const { mockGet, mockPost } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost },
}));

describe("TeacherPrograms", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it("allows an authorized teacher to create a program", async () => {
    const createdProgram = {
      id: "prog-1",
      name: "Hardware Innovation Lab",
      description: "IoT prototyping",
      objectives: "Build a sensor",
      eligibility: "Grades 10-12",
      status: "DRAFT",
      startDate: "2026-03-01T00:00:00.000Z",
      endDate: "2026-10-30T00:00:00.000Z",
      academicYear: { id: "year-1", name: "2026-2027" },
      _count: { enrollments: 0, businessPlans: 0 },
    };

    let programCalls = 0;
    mockGet.mockImplementation((path: string) => {
      if (path === "/api/programs/academic-years") {
        return Promise.resolve([{ id: "year-1", name: "2026-2027", status: "ACTIVE" }]);
      }
      if (path === "/api/programs") {
        programCalls += 1;
        return Promise.resolve(programCalls === 1 ? [] : [createdProgram]);
      }
      return Promise.reject(new Error(`Unexpected ${path}`));
    });
    mockPost.mockResolvedValueOnce(createdProgram);

    render(
      <MemoryRouter>
        <TeacherPrograms />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Create Program" }));

    fireEvent.change(screen.getByPlaceholderText(/Hardware Innovation Lab/i), {
      target: { value: "Hardware Innovation Lab" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Brief overview/i), {
      target: { value: "IoT prototyping" },
    });
    const dateInputs = document.querySelectorAll('input[type="date"]');
    fireEvent.change(dateInputs[0], { target: { value: "2026-03-01" } });
    fireEvent.change(dateInputs[1], { target: { value: "2026-10-30" } });

    const submitButtons = screen.getAllByRole("button", { name: "Create Program" });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        "/api/programs",
        expect.objectContaining({
          academicYearId: "year-1",
          name: "Hardware Innovation Lab",
        }),
      );
    });

    expect(await screen.findByText("Hardware Innovation Lab")).toBeInTheDocument();
  });
});
