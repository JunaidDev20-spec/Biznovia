import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminStudents from "./Students.tsx";

const { mockGet, mockPost, mockPatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPatch: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: {
    get: mockGet,
    post: mockPost,
    patch: mockPatch,
  },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPatch.mockReset();
});

describe("AdminStudents", () => {
  it("shows a response-contract error instead of crashing on the legacy user array response", async () => {
    mockGet.mockResolvedValue([{ id: "user-1", name: "Student", username: "student1" }]);

    render(<AdminStudents />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Student roster service returned an unexpected response.",
    );
    expect(screen.getByRole("heading", { name: "Student roster" })).toBeInTheDocument();
  });

  it("renders institution roster records from the current response contract", async () => {
    mockGet.mockResolvedValue({
      students: [{
        id: "roster-1",
        studentCode: "STU-1",
        fullName: "Roster Student",
        classGrade: "10",
        section: null,
        email: null,
        status: "ACTIVE",
        accountActivated: false,
        account: null,
      }],
      total: 1,
    });

    render(<AdminStudents />);

    expect(await screen.findByRole("button", { name: "Roster Student" })).toBeInTheDocument();
  });

  it("allows an administrator to edit roster fields and refreshes the selected record", async () => {
    const user = userEvent.setup();
    const rosterStudent = {
      id: "roster-1",
      studentCode: "STU-1",
      fullName: "Roster Student",
      classGrade: "10",
      section: null,
      email: null,
      status: "ACTIVE" as const,
      accountActivated: false,
      account: null,
    };
    mockGet.mockResolvedValue({ students: [rosterStudent], total: 1 });
    mockPatch.mockResolvedValue({
      ...rosterStudent,
      fullName: "Updated Student",
      classGrade: "11",
    });

    render(<AdminStudents />);
    await user.click(await screen.findByRole("button", { name: "Roster Student" }));
    await user.click(screen.getByRole("button", { name: "Edit record" }));
    const fullName = screen.getByDisplayValue("Roster Student");
    await user.clear(fullName);
    await user.type(fullName, "Updated Student");
    const classGrade = screen.getByDisplayValue("10");
    await user.clear(classGrade);
    await user.type(classGrade, "11");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mockPatch).toHaveBeenCalledWith("/api/admin/students/roster-1", {
      studentCode: "STU-1",
      fullName: "Updated Student",
      classGrade: "11",
      section: null,
      email: null,
    });
    expect(await screen.findByRole("heading", { name: "Updated Student" })).toBeInTheDocument();
  });
});
