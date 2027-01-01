import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TeacherStudents from "./Students.tsx";

const { mockGet, mockPost, mockPatch } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPatch: vi.fn(),
}));

vi.mock("../../lib/api.ts", () => ({
  api: {
    get: mockGet,
    post: mockPost,
    patch: mockPatch,
  },
}));

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPatch.mockReset();
});

describe("TeacherStudents consolidated roster and credential provisioning", () => {
  it("renders roster, blocks provisioning for missing email, and provisions via Create Accounts & Send Credentials without invitation UI", async () => {
    const user = userEvent.setup();
    mockGet.mockImplementation((path: string) => {
      if (path.startsWith("/api/teacher/roster")) {
        return Promise.resolve([
          {
            id: "roster-1",
            studentCode: "STU-1",
            fullName: "Eligible Student",
            classGrade: "10",
            section: "A",
            email: "eligible@gmail.com",
            status: "ACTIVE",
            accountActivated: false,
            hasEmail: true,
            credentialEmailStatus: null,
          },
          {
            id: "roster-2",
            studentCode: "STU-2",
            fullName: "Missing Email Student",
            classGrade: "10",
            section: "B",
            email: null,
            status: "ACTIVE",
            accountActivated: false,
            hasEmail: false,
            credentialEmailStatus: null,
          },
        ]);
      }
      return Promise.resolve([]);
    });

    mockPost.mockResolvedValue({
      createdCount: 1,
      emailSentCount: 0,
      emailFailedCount: 1,
      provisioningFailedCount: 0,
      results: [
        {
          studentId: "roster-1",
          accountCreated: true,
          emailStatus: "FAILED",
          failureReason: "SMTP authentication failed. Verify SMTP_USER and Gmail App Password.",
          message: "Student account created but credential email delivery failed: SMTP authentication failed. Verify SMTP_USER and Gmail App Password.",
        },
      ],
    });

    render(<TeacherStudents />);

    expect(await screen.findByText("Eligible Student")).toBeInTheDocument();
    expect(screen.getByText("Email missing")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select Missing Email Student" })).toBeDisabled();
    expect(screen.queryByText(/Generate.*invitation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Registration progress/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Select Eligible Student" }));
    await user.click(screen.getByRole("button", { name: /Create Accounts & Send Credentials/i }));

    expect(mockPost).toHaveBeenCalledWith("/api/teacher/students/provision", {
      institutionStudentIds: ["roster-1"],
    });
    expect(await screen.findByText(/1 account created; 0 accepted by SMTP; 1 email delivery failed/)).toBeInTheDocument();
  });

  it("supports resending credentials for failed deliveries", async () => {
    const user = userEvent.setup();
    mockGet.mockResolvedValue([
      {
        id: "roster-3",
        studentCode: "STU-3",
        fullName: "Retry Student",
        classGrade: "11",
        section: null,
        email: "retry@gmail.com",
        status: "ACTIVE",
        accountActivated: true,
        hasEmail: true,
        credentialEmailStatus: "FAILED",
        credentialEmailFailureReason: "SMTP authentication failed. Verify SMTP_USER and Gmail App Password.",
      },
    ]);
    mockPost.mockResolvedValue({
      status: "SENT",
      deliveryState: "ACCEPTED",
      message: "Replacement temporary credential issued and accepted by SMTP server for delivery",
    });

    render(<TeacherStudents />);

    expect(await screen.findByText("SMTP authentication failed. Verify SMTP_USER and Gmail App Password.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reissue credentials" }));

    expect(mockPost).toHaveBeenCalledWith("/api/teacher/students/roster-3/credential-email/reissue");
    expect(await screen.findByText("Replacement temporary credential issued and accepted by SMTP server for delivery")).toBeInTheDocument();
  });
});
