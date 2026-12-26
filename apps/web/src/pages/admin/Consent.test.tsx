import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminConsent from "./Consent.tsx";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../lib/api.ts", () => ({
  api: {
    get: mockGet,
    post: vi.fn(),
  },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockGet.mockImplementation((path: string) => {
    if (path === "/api/consent") return Promise.resolve([]);
    if (path === "/api/admin/programs") return Promise.resolve([{ id: "program-1", name: "Program One" }]);
    if (path === "/api/admin/programs/program-1/enrollments") {
      return Promise.resolve([
        { id: "enrollment-1", status: "ACTIVE", student: { id: "student-1", name: "Current Student", username: "current" } },
        { id: "enrollment-2", status: "WITHDRAWN", student: { id: "student-2", name: "Former Student", username: "former" } },
      ]);
    }
    return Promise.reject(new Error(`Unexpected request: ${path}`));
  });
});

describe("AdminConsent", () => {
  it("loads the current program's active enrollments instead of treating the roster response as an account list", async () => {
    render(<AdminConsent />);

    expect(await screen.findByRole("option", { name: "Current Student (@current)" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Former Student (@former)" })).not.toBeInTheDocument();
    expect(mockGet).not.toHaveBeenCalledWith("/api/admin/students");
  });
});
