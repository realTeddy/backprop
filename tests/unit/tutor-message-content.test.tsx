import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";

describe("TutorMessageContent", () => {
  let TutorMessageContent: typeof import("@/components/tutor-message-content").TutorMessageContent;

  beforeAll(async () => {
    ({ TutorMessageContent } = await import("@/components/tutor-message-content"));
  });

  it("renders markdown and inline math instead of raw syntax", () => {

    const html = renderToStaticMarkup(
      <TutorMessageContent
        text={`A vector can be:\n- a feature list\n- a direction\n\n\\(x = [\\text{height}, \\text{weight}]\\)`}
      />,
    );

    expect(html).toContain("<ul");
    expect(html).toContain("</ul>");
    expect(html).toContain("katex");
    expect(html).not.toContain("\\(");
    expect(html).toContain(">height<");
    expect(html).toContain(">weight<");
  });

  it("keeps the tutor-richtext wrapper class on the shared renderer", () => {

    const html = renderToStaticMarkup(
      <TutorMessageContent text={"Paragraph one\n\nParagraph two"} />,
    );

    expect(html).toContain("tutor-richtext");
  });

  it("renders code fences as plain pre/code without streamdown enhancements (parity regression)", () => {

    const html = renderToStaticMarkup(
      <TutorMessageContent
        text={"Here is some code:\n\n```python\ndef hello():\n    print('world')\n```"}
      />,
    );

    // Should render standard HTML5 code block structure
    expect(html).toContain("<pre>");
    expect(html).toContain("<code");
    expect(html).toContain("python");
    expect(html).toContain("def hello():");
    // Note: single quotes are entity-encoded in HTML
    expect(html).toContain("print");
    expect(html).toContain("world");

    // Should NOT have streamdown code enhancements (data-* attrs, copy button, etc.)
    expect(html).not.toContain("data-streamdown-code");
    expect(html).not.toContain("data-streamdown=\"code-block\"");
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain("Copy");
  });

  it("renders inline code without streamdown enhancements (parity regression)", () => {

    const html = renderToStaticMarkup(
      <TutorMessageContent text={"Use `const x = 5;` to declare a constant."} />,
    );

    // Should render standard inline code
    expect(html).toContain("<code>");
    expect(html).toContain("const x = 5;");

    // Should NOT have streamdown enhancements
    expect(html).not.toContain("data-streamdown");
  });
});
