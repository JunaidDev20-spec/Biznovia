import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Icon } from "./ui.tsx";

describe("Icon", () => {
  it.each(["file", "clock", "check", "x"] as const)(
    "renders the %s named icon with SVG path data",
    (name) => {
      const { container } = render(<Icon name={name} />);

      expect(container.querySelector("path")?.getAttribute("d")).toMatch(/^M/);
    },
  );

  it("renders custom SVG path data", () => {
    const { container } = render(<Icon path="M0 0h24" />);

    expect(container.querySelector("path")?.getAttribute("d")).toBe("M0 0h24");
  });

  it("does not pass an unsupported icon identifier into an SVG path", () => {
    const { container } = render(<Icon path="unknown-icon" />);

    expect(container.querySelector("svg")).toBeNull();
  });
});
