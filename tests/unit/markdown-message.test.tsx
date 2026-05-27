import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownMessage } from "@/components/markdown-message";

describe("MarkdownMessage", () => {
  it("renders lists, code fences, and KaTeX output through the shared wrapper", () => {
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text={"A vector:\n- has magnitude\n- has direction\n\n```ts\nconst x = 1;\n```\n\n\\(x = 1\\)"}
        isStreaming={true}
        allowMath={true}
      />,
    );

    expect(html).toContain("<ul ");
    expect(html).toContain("katex");
    expect(html).toContain("const x = 1;");
  });

  it("applies wrapper classes without changing the render path", () => {
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text="Plain text"
        className="lesson-markdown"
        isStreaming={false}
      />,
    );

    expect(html).toContain("tutor-richtext");
    expect(html).toContain("lesson-markdown");
    expect(html).toContain("Plain text");
  });
});
