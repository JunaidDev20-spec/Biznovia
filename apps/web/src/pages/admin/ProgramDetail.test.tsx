import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProgramDetail from "./ProgramDetail.tsx";

const { mockGet, mockPost, mockDelete, mockPatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockDelete: vi.fn(),
  mockPatch: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost, delete: mockDelete, patch: mockPatch },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockDelete.mockReset();
  mockPatch.mockReset();
  mockGet.mockImplementation((path: string) => {
    if (path === "/api/admin/programs/program-1") {
      return Promise.resolve({
        id: "program-1", name: "Program One", status: "ACTIVE",
        startDate: "2026-01-01T00:00:00.000Z", endDate: "2026-12-31T00:00:00.000Z",
        description: null, participationRules: null, schoolPolicy: null,
        requireGuardianConsent: true, academicYear: { id: "year-1", name: "2026-2027" },
      });
    }
    if (path.endsWith("/assignments")) {
      return Promise.resolve([{ id: "assignment-1", teacher: { id: "teacher-1", name: "Teacher One", username: "teacher1" } }]);
    }
    if (path.endsWith("/enrollments")) {
      return Promise.resolve([{ id: "enrollment-1", status: "WITHDRAWN", student: { id: "student-1", name: "Former Student", username: "former" }, enrolledAt: "2026-01-01", withdrawnAt: "2026-02-01" }]);
    }
    if (path.endsWith("/teachers")) {
      return Promise.resolve([{ id: "teacher-1", name: "Teacher One", username: "teacher1" }]);
    }
    if (path.endsWith("/students")) {
      return Promise.resolve([{ id: "student-1", name: "Former Student", username: "former" }]);
    }
    return Promise.reject(new Error(`Unexpected request: ${path}`));
  });
  mockDelete.mockResolvedValue({});
});

describe("ProgramDetail", () => {
  it("removes assignments by teacher ID and does not offer a duplicate enrollment", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/programs/program-1"]}>
        <Routes><Route path="/admin/programs/:id" element={<ProgramDetail />} /></Routes>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    expect(mockDelete).toHaveBeenCalledWith("/api/admin/programs/program-1/assignments/teacher-1");
    const studentSelect = screen.getAllByRole("combobox")[1];
    expect(studentSelect).not.toHaveTextContent("Former Student");
  });
});
