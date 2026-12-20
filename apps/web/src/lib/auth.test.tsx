import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./auth.tsx";
import { useAuth } from "./useAuth.ts";
import { setToken } from "./api.ts";
import Login from "../pages/Login.tsx";

const MOCK_TEACHER = {
  id: "t-1",
  username: "teacher",
  email: "teacher@biznovia.test",
  name: "Ms. Patel",
  role: "TEACHER" as const,
  schoolId: "school-1",
  status: "ACTIVE",
  school: { name: "Demo School", slug: "demo-school" },
};

function DashboardStub({ label }: { label: string }) {
  const { logout } = useAuth();
  return (
    <div>
      <h1>{label}</h1>
      <button type="button" onClick={logout}>
        Sign out stub
      </button>
    </div>
  );
}

function renderAuthFlow(initialEntry = "/login") {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={<DashboardStub label="Admin Dashboard" />} />
          <Route path="/teacher" element={<DashboardStub label="Teacher Dashboard" />} />
          <Route path="/student" element={<DashboardStub label="Student Dashboard" />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AuthProvider + Login flow", () => {
  it("shows the login form immediately when no token is stored", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/auth/demo-credentials")) {
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAuthFlow("/login");

    expect(await screen.findByLabelText("Email Address", { selector: "input" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/auth/me"))).toBe(false);
  });

  it("redirects an authenticated visitor with a valid token to their role dashboard", async () => {
    setToken("valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/me")) {
          return Promise.resolve(jsonResponse({ data: MOCK_TEACHER }));
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    renderAuthFlow("/login");

    expect(await screen.findByRole("heading", { name: "Teacher Dashboard" })).toBeInTheDocument();
    expect(localStorage.getItem("youthbiz_token")).toBe("valid-token");
  });

  it("clears an expired token (401) and displays the login form", async () => {
    setToken("expired-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/me")) {
          return Promise.resolve(
            jsonResponse({ error: { message: "Invalid or expired token" } }, 401),
          );
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    renderAuthFlow("/login");

    expect(await screen.findByLabelText("Email Address", { selector: "input" })).toBeInTheDocument();
    expect(localStorage.getItem("youthbiz_token")).toBeNull();
  });

  it("clears an invalid token returning malformed user payload and shows the login form", async () => {
    setToken("malformed-session-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/me")) {
          return Promise.resolve(jsonResponse({ data: {} }));
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    renderAuthFlow("/login");

    expect(await screen.findByLabelText("Email Address", { selector: "input" })).toBeInTheDocument();
    expect(localStorage.getItem("youthbiz_token")).toBeNull();
  });

  it("stores token and redirects to role dashboard on successful login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/login")) {
          return Promise.resolve(
            jsonResponse({ data: { token: "new-jwt", user: MOCK_TEACHER } }),
          );
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    renderAuthFlow("/login");

    await userEvent.type(
      await screen.findByLabelText("Email Address", { selector: "input" }),
      "teacher@biznovia.test",
    );
    await userEvent.type(
      screen.getByLabelText("Password", { selector: "input" }),
      "secret123",
    );
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByRole("heading", { name: "Teacher Dashboard" })).toBeInTheDocument();
    expect(localStorage.getItem("youthbiz_token")).toBe("new-jwt");
  });

  it("displays an error message and stays on /login when authentication fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/login")) {
          return Promise.resolve(
            jsonResponse({ error: { message: "Invalid email or password" } }, 401),
          );
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    renderAuthFlow("/login");

    await userEvent.type(
      await screen.findByLabelText("Email Address", { selector: "input" }),
      "teacher@biznovia.test",
    );
    await userEvent.type(
      screen.getByLabelText("Password", { selector: "input" }),
      "wrong",
    );
    await userEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(localStorage.getItem("youthbiz_token")).toBeNull();
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
  });

  it("clears session on logout and ignores stale in-flight /api/auth/me responses", async () => {
    let resolveMe: ((value: Response) => void) | null = null;
    setToken("stale-token");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/me")) {
          return new Promise<Response>((resolve) => {
            resolveMe = resolve;
          });
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    function Harness() {
      const { user, loading, logout } = useAuth();
      return (
        <div>
          <span data-testid="state">{loading ? "loading" : user ? user.role : "anon"}</span>
          <button type="button" onClick={logout}>
            Logout
          </button>
        </div>
      );
    }

    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    await waitFor(() => expect(resolveMe).not.toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "Logout" }));

    expect(localStorage.getItem("youthbiz_token")).toBeNull();
    expect(screen.getByTestId("state")).toHaveTextContent("anon");

    // Stale /api/auth/me resolves after logout — must NOT restore user
    resolveMe!(jsonResponse({ data: MOCK_TEACHER }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId("state")).toHaveTextContent("anon");
  });

  it("allows visiting /login cleanly after logout from dashboard", async () => {
    setToken("valid-token");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/auth/me")) {
          return Promise.resolve(jsonResponse({ data: MOCK_TEACHER }));
        }
        return Promise.resolve(jsonResponse({ error: { message: "Not found" } }, 404));
      }),
    );

    const { unmount } = renderAuthFlow("/login");
    expect(await screen.findByRole("heading", { name: "Teacher Dashboard" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Sign out stub" }));
    expect(localStorage.getItem("youthbiz_token")).toBeNull();
    unmount();

    renderAuthFlow("/login");
    expect(await screen.findByLabelText("Email Address", { selector: "input" })).toBeInTheDocument();
  });
});
