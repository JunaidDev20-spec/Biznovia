import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminTeachers from "./Teachers";
import { api } from "../../lib/api";

vi.mock("../../lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

describe("AdminTeachers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders teacher accounts and invitations", async () => {
    vi.mocked(api.get).mockResolvedValue({
      teachers: [{ id: "1", name: "A Teacher", username: "ateacher", email: "teacher@example.com", status: "ACTIVE", createdAt: "2026-01-01" }],
      invitations: [{ id: "2", name: "Pending Teacher", email: "pending@example.com", status: "PENDING", expiresAt: "2026-12-31T00:00:00.000Z", redeemedAt: null, revokedAt: null, createdAt: "2026-01-01" }],
    });

    render(<MemoryRouter><AdminTeachers /></MemoryRouter>);

    expect(await screen.findByText("A Teacher")).toBeInTheDocument();
    expect(screen.getByText("teacher@example.com")).toBeInTheDocument();
    expect(screen.getByText("ACTIVE")).toBeInTheDocument();
    expect(screen.getByText("PENDING")).toBeInTheDocument();
  });

  it("creates an invitation and displays its copyable activation link", async () => {
    vi.mocked(api.get).mockResolvedValue({ teachers: [], invitations: [] });
    vi.mocked(api.post).mockResolvedValue({
      invitation: { id: "1" },
      token: "secret-token",
      activationPath: "/activate/teacher#token=secret-token",
    });

    render(<MemoryRouter><AdminTeachers /></MemoryRouter>);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Full name"), "New Teacher");
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "Invite teacher" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      "/api/admin/teachers/invitations",
      expect.objectContaining({ name: "New Teacher", email: "new@example.com" }),
    ));
    expect(screen.getByLabelText("Invitation link")).toHaveValue(
      `${window.location.origin}/activate/teacher#token=secret-token`,
    );
  });

  it("shows invitation creation errors", async () => {
    vi.mocked(api.get).mockResolvedValue({ teachers: [], invitations: [] });
    vi.mocked(api.post).mockRejectedValue(new Error("Email already has an invitation"));

    render(<MemoryRouter><AdminTeachers /></MemoryRouter>);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Full name"), "New Teacher");
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.click(screen.getByRole("button", { name: "Invite teacher" }));

    expect(await screen.findByText("Email already has an invitation")).toBeInTheDocument();
  });
});
