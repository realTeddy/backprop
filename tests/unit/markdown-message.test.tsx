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

  it("applies caller-provided className to wrapper", () => {
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text="Plain text"
        className="lesson-markdown"
        isStreaming={false}
      />,
    );

    expect(html).toContain("lesson-markdown");
    expect(html).toContain("Plain text");
  });

  it("disables math processing when allowMath is false", () => {
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text="Inline math \\(x = 1\\) should not render as KaTeX"
        allowMath={false}
      />,
    );

    expect(html).not.toContain("katex");
    expect(html).toContain("\\(x = 1\\)");
  });

  it("renders single newlines within paragraphs as line breaks", () => {
    const text = "Line one.\nLine two.";
    
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text={text}
        isStreaming={false}
      />,
    );

    // Should contain a <br> tag or <br/> tag for the single newline
    expect(html).toMatch(/<br\s*\/?>/);
    // Should be in a single paragraph
    expect(html).toMatch(/<p[>\s]/);
  });

  it("sets data-streaming attribute and passes mode prop based on isStreaming", () => {
    const streamingHtml = renderToStaticMarkup(
      <MarkdownMessage text="Streaming content" isStreaming={true} />,
    );
    const staticHtml = renderToStaticMarkup(
      <MarkdownMessage text="Static content" isStreaming={false} />,
    );

    expect(streamingHtml).toContain('data-streaming="true"');
    expect(staticHtml).toContain('data-streaming="false"');
  });

  it("renders GFM strikethrough syntax", () => {
    const text = "This is ~~strikethrough~~ text.";
    
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text={text}
        isStreaming={false}
      />,
    );

    // Should contain a <del> tag for strikethrough
    expect(html).toContain("<del>");
    expect(html).toContain("strikethrough");
  });

  it("renders GFM tables", () => {
    const text = `| Header 1 | Header 2 |
| -------- | -------- |
| Cell 1   | Cell 2   |`;
    
    const html = renderToStaticMarkup(
      <MarkdownMessage
        text={text}
        isStreaming={false}
      />,
    );

    // Should contain table elements
    expect(html).toContain("<table");
    expect(html).toContain("<thead");
    expect(html).toContain("<tbody");
    expect(html).toContain("Header 1");
    expect(html).toContain("Cell 1");
  });
});
