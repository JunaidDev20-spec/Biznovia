import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SuperAdmin from "./SuperAdmin";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

const institution = {
  id: "institution-1",
  name: "Greenwood High",
  slug: "greenwood-high",
  status: "ACTIVE" as const,
  _count: { users: 12, enterprisePrograms: 3, institutionStudents: 8 },
};

const dashboard = {
  institutions: 3,
  activeInstitutions: 2,
  suspendedInstitutions: 1,
  users: 42,
  institutionAdmins: 4,
  activeUsers: 35,
};

function mockLoads(admins: Array<{
  id: string;
  name: string;
  username: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
}> = []) {
  vi.mocked(api.get).mockImplementation(async (path: string) => {
    if (path === "/api/super-admin/dashboard") return dashboard;
    if (path === "/api/super-admin/institutions") return [institution];
    if (path === "/api/super-admin/institutions/institution-1/admins") return admins;
    throw new Error(`Unexpected GET ${path}`);
  });
}

describe("SuperAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders platform statistics and institutions", async () => {
    mockLoads();
    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);

    expect(await screen.findByText("Greenwood High")).toBeInTheDocument();
    expect(screen.getByText("Institution Admins")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("lists institution administrators and supports creation", async () => {
    mockLoads([{
      id: "admin-1",
      name: "Existing Admin",
      username: "existing_admin",
      email: "admin@school.test",
      status: "ACTIVE",
      createdAt: "2026-12-30T00:00:00.000Z",
    }]);
    vi.mocked(api.post).mockResolvedValue({ id: "admin-2" });

    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Manage admins" }));

    expect(await screen.findByText("Existing Admin")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Full name"), "New Admin");
    await user.type(screen.getByLabelText("Username"), "new_admin");
    await user.type(screen.getByLabelText("Email"), "new@school.test");
    await user.type(screen.getByLabelText("Password"), "Password123");
    await user.type(screen.getByLabelText("Confirm password"), "Password123");
    await user.click(screen.getByRole("button", { name: "Create administrator" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      "/api/super-admin/institutions/institution-1/admins",
      {
        name: "New Admin",
        username: "new_admin",
        email: "new@school.test",
        password: "Password123",
      },
    ));
    expect(await screen.findByText("Institution administrator created.")).toBeInTheDocument();
  });

  it("rejects mismatched administrator passwords", async () => {
    mockLoads();
    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Manage admins" }));

    await user.type(screen.getByLabelText("Full name"), "New Admin");
    await user.type(screen.getByLabelText("Username"), "new_admin");
    await user.type(screen.getByLabelText("Email"), "new@school.test");
    await user.type(screen.getByLabelText("Password"), "Password123");
    await user.type(screen.getByLabelText("Confirm password"), "Different123");
    await user.click(screen.getByRole("button", { name: "Create administrator" }));

    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("suspends and reactivates institution administrators", async () => {
    let adminStatus: "ACTIVE" | "SUSPENDED" = "ACTIVE";
    vi.mocked(api.get).mockImplementation(async (path: string) => {
      if (path === "/api/super-admin/dashboard") return dashboard;
      if (path === "/api/super-admin/institutions") return [institution];
      if (path === "/api/super-admin/institutions/institution-1/admins") return [{
        id: "admin-1",
        name: "Existing Admin",
        username: "existing_admin",
        email: "admin@school.test",
        status: adminStatus,
        createdAt: "2026-12-30T00:00:00.000Z",
      }];
      throw new Error(`Unexpected GET ${path}`);
    });
    vi.mocked(api.patch).mockImplementation(async (path: string, body: unknown) => {
      if (path.endsWith("/admins/admin-1/status") && (body as { status: string }).status === "SUSPENDED") {
        adminStatus = "SUSPENDED";
      } else if (path.endsWith("/admins/admin-1/status")) {
        adminStatus = "ACTIVE";
      }
      return { id: "admin-1", status: adminStatus };
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Manage admins" }));
    const suspendButtons = await screen.findAllByRole("button", { name: "Suspend" });
    await user.click(suspendButtons[suspendButtons.length - 1]);

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(
      "/api/super-admin/institutions/institution-1/admins/admin-1/status",
      { status: "SUSPENDED" },
    ));
    expect(await screen.findByRole("button", { name: "Activate" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Activate" }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(
      "/api/super-admin/institutions/institution-1/admins/admin-1/status",
      { status: "ACTIVE" },
    ));
  });

  it("confirms and suspends an institution", async () => {
    mockLoads([{
      id: "admin-1",
      name: "Existing Admin",
      username: "existing_admin",
      email: "admin@school.test",
      status: "ACTIVE",
      createdAt: "2026-12-30T00:00:00.000Z",
    }]);
    vi.mocked(api.patch).mockResolvedValue({ id: "institution-1", status: "SUSPENDED" });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Suspend" }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith(
      "/api/super-admin/institutions/institution-1/status",
      { status: "SUSPENDED" },
    ));
  });

  it("shows institution loading and API errors", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("Could not load platform data"));
    render(<MemoryRouter><SuperAdmin /></MemoryRouter>);
    expect(await screen.findByText("Could not load platform data")).toBeInTheDocument();
  });
});
