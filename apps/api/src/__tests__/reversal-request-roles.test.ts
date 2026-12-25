import { beforeEach, describe, expect, it, vi } from "vitest";
import prisma from "../lib/prisma.js";

vi.mock("../lib/prisma.js", () => ({
  default: {
    reversalRequest: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}));

import {
  getReversalRequest,
  listReversalRequests,
} from "../services/reversal-request.js";

describe("reversal request read roles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies listing requests for unsupported roles", async () => {
    await expect(
      listReversalRequests("school-1", "AUDITOR", "user-1"),
    ).rejects.toMatchObject({ status: 403 });
    expect(prisma.reversalRequest.findMany).not.toHaveBeenCalled();
  });

  it("denies retrieving requests for unsupported roles", async () => {
    await expect(
      getReversalRequest("school-1", "request-1", "AUDITOR", "user-1"),
    ).rejects.toMatchObject({ status: 403 });
    expect(prisma.reversalRequest.findFirst).not.toHaveBeenCalled();
  });
});
