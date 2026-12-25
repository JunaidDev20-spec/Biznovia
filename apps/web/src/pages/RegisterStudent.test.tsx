import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import RegisterStudent from "./RegisterStudent.tsx";
import { api } from "../lib/api.ts";

const { establishSessionMock } = vi.hoisted(() => ({ establishSessionMock: vi.fn() }));

vi.mock("../lib/useAuth.ts", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    establishSession: establishSessionMock,
  }),
}));

vi.mock("../lib/api.ts", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
  establishSessionMock.mockResolvedValue(undefined);
});

describe("RegisterStudent", () => {
  it("shows invalid invitation state for missing or invalid tokens", async () => {
    vi.mocked(api.get).mockResolvedValue({ status: "INVALID" } as never);
    render(
      <MemoryRouter initialEntries={["/register/student?token=bad-token"]}>
        <RegisterStudent />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Invalid registration link")).toBeInTheDocument();
  });

  it("validates password confirmation and activates a valid invitation", async () => {
    vi.mocked(api.get).mockResolvedValue({
      status: "VALID",
      schoolName: "Test School",
      programName: "Test Program",
      cohortName: "Grade 10",
      teamName: null,
      studentName: "Test Student",
    } as never);
    vi.mocked(api.post).mockResolvedValue({ token: "jwt-token" } as never);

    render(
      <MemoryRouter initialEntries={["/register/student?token=good-token"]}>
        <RegisterStudent />
      </MemoryRouter>,
    );

    await screen.findByText("Activate your account");
    await userEvent.type(screen.getByLabelText("Username"), "test_student");
    await userEvent.type(screen.getByLabelText("Personal email"), "student@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "password123");
    await userEvent.type(screen.getByLabelText("Confirm password"), "different123");
    await userEvent.click(screen.getByRole("button", { name: "Activate account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match");

    await userEvent.clear(screen.getByLabelText("Confirm password"));
    await userEvent.type(screen.getByLabelText("Confirm password"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/auth/activate-student", {
      invitationToken: "good-token",
      username: "test_student",
      email: "student@example.com",
      password: "password123",
    }));
    await waitFor(() => expect(establishSessionMock).toHaveBeenCalledWith("jwt-token"));
  });
});
