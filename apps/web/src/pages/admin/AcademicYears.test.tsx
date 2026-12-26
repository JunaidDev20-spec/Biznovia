import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AcademicYears from "./AcademicYears.tsx";

const { mockGet, mockPost, mockPatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPatch: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: { get: mockGet, post: mockPost, patch: mockPatch },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPatch.mockReset();
});

describe("AcademicYears", () => {
  it("rejects an invalid date range before making an API request", async () => {
    mockGet.mockResolvedValue([]);
    const { container } = render(<AcademicYears />);
    const createButton = await screen.findByRole("button", { name: "Create year" });
    const nameInput = container.querySelector<HTMLInputElement>("input:not([type='date'])");
    const dateInputs = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    if (!nameInput) throw new Error("Academic year name input was not rendered");
    if (dateInputs.length !== 2) throw new Error("Academic year date inputs were not rendered");
    fireEvent.change(nameInput, { target: { value: "2026-2027" } });
    fireEvent.change(dateInputs[0], { target: { value: "2026-09-02" } });
    fireEvent.change(dateInputs[1], { target: { value: "2026-09-01" } });
    fireEvent.click(createButton);

    expect(await screen.findByText("End date must be on or after start date")).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("saves changes to an existing institution academic year", async () => {
    mockGet.mockResolvedValue([{
      id: "year-1",
      name: "2026-2027",
      startDate: "2026-01-01T00:00:00.000Z",
      endDate: "2026-12-31T00:00:00.000Z",
      status: "ACTIVE",
      _count: { programs: 0, businesses: 0 },
    }]);
    mockPatch.mockResolvedValue({});
    const { container } = render(<AcademicYears />);

    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(mockPatch).toHaveBeenCalledWith(
      "/api/admin/academic-years/year-1",
      {
        name: "2026-2027",
        startDate: "2026-01-01T00:00:00.000Z",
        endDate: "2026-12-31T00:00:00.000Z",
      },
    ));
    expect(container.querySelectorAll('input[type="date"]')).toHaveLength(2);
  });
});
