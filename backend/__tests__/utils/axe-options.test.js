import { describe, it, expect } from "vitest";
import { sanitizeAxeOptions } from "../../utils/axe-options.js";

describe("sanitizeAxeOptions", () => {
  it("returns null for empty input", () => {
    expect(sanitizeAxeOptions(null)).toBeNull();
    expect(sanitizeAxeOptions({})).toBeNull();
    expect(sanitizeAxeOptions({ tags: [] })).toBeNull();
  });

  it("keeps allowed tags and drops unknown ones", () => {
    const result = sanitizeAxeOptions({
      tags: ["wcag22aa", "best-practice", "not-a-tag", "section508"],
    });
    expect(result.tags).toEqual(["wcag22aa", "best-practice", "section508"]);
  });

  it("accepts comma-separated disable lists", () => {
    const result = sanitizeAxeOptions({
      disableRules: "color-contrast, image-alt, nope!",
    });
    expect(result.disableRules).toEqual(["color-contrast", "image-alt"]);
  });

  it("rejects unsafe selectors", () => {
    const result = sanitizeAxeOptions({
      exclude: ["javascript:alert(1)", "<script>", "#cookie-banner"],
    });
    expect(result.exclude).toEqual(["#cookie-banner"]);
  });

  it("sanitizes declarative custom rules", () => {
    const result = sanitizeAxeOptions({
      customRules: [
        {
          type: "exists",
          selector: "main, [role=main]",
          help: "Page must have a main landmark",
          impact: "serious",
        },
        {
          type: "has-attribute",
          selector: "html",
          attribute: "lang",
          help: "html must have lang",
        },
        {
          type: "forbidden",
          selector: "marquee",
          help: "Do not use marquee",
        },
        { type: "exists", selector: "javascript:alert(1)" },
        { type: "eval-js", selector: "body", evaluate: "process.exit(1)" },
      ],
    });

    expect(result.customRules).toHaveLength(3);
    expect(result.customRules[0].id).toMatch(/^custom-exists-/);
    expect(result.customRules[1].attribute).toBe("lang");
    expect(result.customRules.map((rule) => rule.type)).toEqual([
      "exists",
      "has-attribute",
      "forbidden",
    ]);
  });
});
