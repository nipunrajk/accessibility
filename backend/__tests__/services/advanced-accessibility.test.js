import { describe, it, expect, vi } from "vitest";
import { analyzeAxTree } from "../../services/accessibility/advanced-accessibility.service.js";
import { buildStandardsEvidence } from "../../services/accessibility/standards-map.service.js";

vi.mock("../../services/browser.service.js", () => ({
  getBrowser: vi.fn(),
}));

vi.mock("../../utils/logger.js", () => ({
  default: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

describe("analyzeAxTree", () => {
  it("flags unnamed buttons and missing main landmark", () => {
    const issues = analyzeAxTree([
      {
        nodeId: "1",
        role: { value: "button" },
        name: { value: "" },
        ignored: false,
      },
      {
        nodeId: "2",
        role: { value: "generic" },
        name: { value: "Page" },
        ignored: false,
      },
    ]);

    expect(issues.some((issue) => issue.wcag === "4.1.2")).toBe(true);
    expect(
      issues.some((issue) => issue.message.includes("main landmark")),
    ).toBe(true);
  });

  it("does not flag named controls", () => {
    const issues = analyzeAxTree([
      {
        nodeId: "1",
        role: { value: "button" },
        name: { value: "Save" },
        ignored: false,
      },
      {
        nodeId: "2",
        role: { value: "main" },
        name: { value: "Content" },
        ignored: false,
      },
    ]);

    expect(issues).toHaveLength(0);
  });
});

describe("buildStandardsEvidence", () => {
  it("lists failed WCAG criteria on WCAG, 508, and EN 301 549", () => {
    const evidence = buildStandardsEvidence([
      {
        title: "Contrast",
        wcagCriteria: ["1.4.3"],
        requiresManualCheck: false,
      },
      {
        title: "Name, role, value",
        wcagCriteria: ["4.1.2"],
        requiresManualCheck: false,
      },
    ]);

    expect(evidence.wcag22.target).toBe("Level AA");
    expect(evidence.wcag22.failedCriteria).toEqual(["1.4.3", "4.1.2"]);
    expect(evidence.section508.failedCriteria).toContain("1.4.3");
    expect(evidence.en301549.failedCriteria).toContain("4.1.2");
    expect(evidence.status).toBe("gaps-found");
    expect(evidence.limitations.length).toBeGreaterThan(0);
  });

  it("reports no automated gaps when there are no issues", () => {
    const evidence = buildStandardsEvidence([]);
    expect(evidence.status).toBe("no-automated-gaps");
    expect(evidence.wcag22.failedCriteria).toEqual([]);
  });
});
