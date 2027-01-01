import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ActivateTeacher from "./ActivateTeacher";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

vi.mock("../lib/useAuth", () => ({
  useAuth: () => ({ establishSession: vi.fn().mockResolvedValue(undefined) }),
}));

describe("ActivateTeacher", () => {
  beforeEach(() => vi.clearAllMocks());

  it("activates a valid teacher invitation", async () => {
    vi.mocked(api.post).mockImplementation(async (path: string) => {
      if (path === "/api/auth/activate-teacher/preview") {
        return {
          status: "VALID",
          schoolName: "Test School",
          teacherName: "New Teacher",
          email: "new@example.com",
        } as never;
      }
      return { token: "session-token", user: { role: "TEACHER" } } as never;
    });

    render(
      <MemoryRouter initialEntries={["/activate/teacher#token=valid-token"]}>
        <Routes>
          <Route path="/activate/teacher" element={<ActivateTeacher />} />
        </Routes>
      </MemoryRouter>,
    );

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Username"), "new_teacher");
    await user.type(screen.getByLabelText("Password"), "Teacher123!");
    await user.type(screen.getByLabelText("Confirm password"), "Teacher123!");
    await user.click(screen.getByRole("button", { name: "Activate account" }));

    expect(api.post).toHaveBeenCalledWith("/api/auth/activate-teacher", {
      invitationToken: "valid-token",
      username: "new_teacher",
      password: "Teacher123!",
    });
  });

  it("shows expired invitation state", async () => {
    vi.mocked(api.post).mockResolvedValue({ status: "EXPIRED", schoolName: "Test School" } as never);

    render(
      <MemoryRouter initialEntries={["/activate/teacher?token=expired-token"]}>
        <Routes>
          <Route path="/activate/teacher" element={<ActivateTeacher />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("This invitation has expired")).toBeInTheDocument();
  });

  it("shows revoked invitation state", async () => {
    vi.mocked(api.post).mockResolvedValue({ status: "REVOKED", schoolName: "Test School" } as never);

    render(
      <MemoryRouter initialEntries={["/activate/teacher?token=revoked-token"]}>
        <Routes>
          <Route path="/activate/teacher" element={<ActivateTeacher />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("This invitation has been revoked")).toBeInTheDocument();
  });
});
