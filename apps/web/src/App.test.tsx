import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.tsx";
import type { AuthState, AuthUser } from "./lib/auth-context.ts";

let mockAuthState: AuthState = {
  user: null,
  loading: false,
  login: vi.fn(),
  logout: vi.fn(),
  refresh: vi.fn(),
  establishSession: vi.fn(),
};

vi.mock("./lib/useAuth.ts", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("./lib/api.ts", () => ({
  api: {
    get: vi.fn().mockRejectedValue(new Error("disabled in test")),
    post: vi.fn(),
  },
  setToken: vi.fn(),
  clearToken: vi.fn(),
}));

function makeUser(role: AuthUser["role"]): AuthUser {
  return {
    id: `u-${role.toLowerCase()}`,
    username: role.toLowerCase(),
    email: `${role.toLowerCase()}@biznovia.test`,
    name: `Test ${role}`,
    role,
    schoolId: "school-1",
    status: "ACTIVE",
    school: { name: "Test School", slug: "test-school" },
  };
}

function renderAt(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

beforeEach(() => {
  mockAuthState = {
    user: null,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
    establishSession: vi.fn(),
  };
  window.history.pushState({}, "", "/");
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
  Element.prototype.scrollIntoView = vi.fn();
});

describe("App routing and public homepage", () => {
  it("renders the public Biznovia homepage at / for unauthenticated visitors", () => {
    renderAt("/");

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Building tomorrow's entrepreneurs, today.",
      }),
    ).toBeInTheDocument();

    const primaryNav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(primaryNav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "#home");
    expect(within(primaryNav).getByRole("link", { name: "About" })).toHaveAttribute("href", "#about");
    expect(within(primaryNav).getByRole("link", { name: "Product" })).toHaveAttribute("href", "#product");
    expect(within(primaryNav).getByRole("link", { name: "How It Works" })).toHaveAttribute("href", "#how-it-works");
    expect(within(primaryNav).getByRole("link", { name: "Contact" })).toHaveAttribute("href", "#contact");

    const header = screen.getByRole("banner");
    expect(within(header).getAllByRole("link", { name: "Sign In" })[0]).toHaveAttribute("href", "/login");
    expect(within(header).getAllByRole("link", { name: "Get Started" })[0]).toHaveAttribute("href", "#contact");
  });

  it("shows a role-accurate Go to Dashboard CTA for authenticated visitors on /", () => {
    mockAuthState.user = makeUser("TEACHER");
    renderAt("/");

    const header = screen.getByRole("banner");
    expect(within(header).getAllByRole("link", { name: "Go to Dashboard" })[0]).toHaveAttribute(
      "href",
      "/teacher",
    );
  });

  it.each([
    ["SUPER_ADMIN", "/super-admin"],
    ["ADMIN", "/admin"],
    ["TEACHER", "/teacher"],
    ["STUDENT", "/student"],
  ] as const)("maps %s role to %s on homepage", (role, expectedPath) => {
    mockAuthState.user = makeUser(role);
    renderAt("/");

    const header = screen.getByRole("banner");
    expect(within(header).getAllByRole("link", { name: "Go to Dashboard" })[0]).toHaveAttribute(
      "href",
      expectedPath,
    );
  });

  it.each(["/super-admin", "/admin", "/teacher", "/student"])(
    "redirects unauthenticated visitors from %s to /login",
    async (protectedPath) => {
      renderAt(protectedPath);

      expect(
        await screen.findByRole("button", { name: "Login" }),
      ).toBeInTheDocument();
      expect(window.location.pathname).toBe("/login");
    },
  );

  it("keeps role-specific dashboard routes isolated", () => {
    mockAuthState.user = makeUser("ADMIN");
    renderAt("/super-admin");
    expect(window.location.pathname).toBe("/admin");

    mockAuthState.user = makeUser("SUPER_ADMIN");
    renderAt("/admin");
    expect(window.location.pathname).toBe("/super-admin");
  });

  it("redirects unknown paths to the public homepage", () => {
    renderAt("/non-existent-route");

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Building tomorrow's entrepreneurs, today.",
      }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("toggles the accessible mobile navigation menu", async () => {
    renderAt("/");

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Close navigation menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("switches Product Showcase role workspace tabs", async () => {
    renderAt("/");

    const teacherTab = screen.getByRole("tab", { name: "Teacher Oversight" });
    await userEvent.click(teacherTab);

    expect(teacherTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("heading", {
        name: "Supervise cohorts, approvals, and financial integrity",
      }),
    ).toBeInTheDocument();
  });

  it("switches Hero interactive preview modules by click and keyboard", async () => {
    renderAt("/");

    const tablist = screen.getByRole("tablist", {
      name: "Illustrative Biznovia workspace modules",
    });
    const dashboardTab = within(tablist).getByRole("tab", { name: "Dashboard" });
    const reportsTab = within(tablist).getByRole("tab", { name: "Reports" });

    expect(dashboardTab).toHaveAttribute("aria-selected", "true");
    await userEvent.click(reportsTab);
    expect(reportsTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText("Illustrative visual layout only — no live financial values"),
    ).toBeInTheDocument();

    await userEvent.keyboard("{Home}");
    expect(dashboardTab).toHaveAttribute("aria-selected", "true");
  });

  it("switches How It Works workflow stages by click and keyboard", async () => {
    renderAt("/");

    const tablist = screen.getByRole("tablist", {
      name: "Biznovia institutional workflow stages",
    });
    const stage1 = within(tablist).getByRole("tab", { name: /Configure Year & Programs/i });
    const stage4 = within(tablist).getByRole("tab", { name: /Operate, Record & Review/i });

    expect(stage1).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Stage 01 of 04")).toBeInTheDocument();

    await userEvent.click(stage4);
    expect(stage4).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Stage 04 of 04")).toBeInTheDocument();

    await userEvent.keyboard("{Home}");
    expect(stage1).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Stage 01 of 04")).toBeInTheDocument();
  });

  it("closes the mobile menu with Escape and marks it aria-hidden when closed", async () => {
    renderAt("/");

    const drawer = document.getElementById("public-mobile-menu");
    expect(drawer).toHaveAttribute("aria-hidden", "true");

    const toggle = screen.getByRole("button", { name: "Open navigation menu" });
    await userEvent.click(toggle);
    expect(drawer).toHaveAttribute("aria-hidden", "false");

    await userEvent.keyboard("{Escape}");
    expect(drawer).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "Open navigation menu" })).toHaveFocus();
  });
});
