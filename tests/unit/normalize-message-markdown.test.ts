import { describe, expect, it } from "vitest";
import { normalizeMessageMarkdown } from "@/lib/markdown/normalize-message-markdown";

describe("normalizeMessageMarkdown", () => {
  it("converts escaped LaTeX delimiters into markdown math delimiters", () => {
    expect(
      normalizeMessageMarkdown(
        "Inline: \\(x = y\\)\n\nBlock:\n\\[x^2 + y^2 = z^2\\]",
      ),
    ).toBe("Inline: $x = y$\n\nBlock:\n$$x^2 + y^2 = z^2$$");
  });

  it("leaves plain markdown without escaped math delimiters unchanged", () => {
    expect(normalizeMessageMarkdown("- item one\n- item two")).toBe(
      "- item one\n- item two",
    );
  });
});
