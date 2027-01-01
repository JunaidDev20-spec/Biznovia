import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import AdminProposals from "./Proposals.tsx";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockGet.mockResolvedValue([{
    id: "plan-1",
    name: "Student bakery",
    status: "SUBMITTED",
    submittedAt: null,
    reviewedAt: null,
    feedback: null,
    program: { id: "program-1", name: "Program One" },
    student: { id: "student-1", name: "Student One", username: "student1" },
    reviewedBy: null,
    business: null,
    estimatedInvestmentPaise: null,
    expectedRevenuePaise: null,
    description: null,
    productOrService: "Cookies",
    targetCustomers: "Students",
    problemNeed: "Healthy snacks",
    valueProposition: "Fresh food",
    expectedSellingPricePaise: null,
    estimatedCostPaise: null,
    objectives: "Learn business",
    teamResponsibilities: "Bake and sell",
  }]);
});

describe("AdminProposals", () => {
  it("opens a read-only plan view without offering an administrator review action", async () => {
    render(<AdminProposals />);

    expect(await screen.findByText("Student bakery")).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith("/api/business-plans");

    fireEvent.click(await screen.findByRole("button", { name: "View" }));

    expect(await screen.findByText("Administrative view only")).toBeInTheDocument();
    expect(screen.getByText("Cookies")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Review" })).not.toBeInTheDocument();
  });

  it("renders the empty business plans state", async () => {
    mockGet.mockResolvedValueOnce([]);

    render(<AdminProposals />);

    expect(await screen.findByText("No business plans")).toBeInTheDocument();
    expect(screen.getByText("Plans appear here after students submit them for review.")).toBeInTheDocument();
  });

  it("shows a clear error when the plans request fails", async () => {
    mockGet.mockRejectedValueOnce(new Error("Business plans unavailable"));

    render(<AdminProposals />);

    expect(await screen.findByText("Business plans unavailable")).toBeInTheDocument();
  });
});
