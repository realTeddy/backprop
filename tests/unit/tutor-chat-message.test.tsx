import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/tutor-message-content", () => ({
  TutorMessageContent: ({
    text,
    isStreaming,
  }: {
    text: string;
    isStreaming?: boolean;
  }) => (
    <div data-testid="content" data-streaming={String(isStreaming)}>
      {text}
    </div>
  ),
}));

vi.mock("@/components/tutor-inline-pyodide-sections", () => ({
  TutorInlinePyodideSections: ({ sections }: { sections: Array<{ title: string }> }) => (
    <div data-testid="pyodide" data-sections={sections.length}>
      pyodide
    </div>
  ),
}));

describe("TutorChatMessage", () => {
  it("renders assistant text and pyodide sections together", async () => {
    const { TutorChatMessage } = await import("@/components/tutor-chat-message");
    const { SHOW_PYODIDE_SECTIONS_PART_TYPE } = await import(
      "@/lib/ai/tutor-inline-pyodide"
    );

    const html = renderToStaticMarkup(
      <TutorChatMessage
        id="assistant-1"
        role="assistant"
        parts={[
          { type: "text", text: "Run this next.", state: "done" },
          {
            type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
            toolCallId: "tool-call-1",
            state: "output-available",
            input: {},
            output: {
              sections: [
                {
                  title: "Vector warm-up",
                  instructions: "Run it",
                  code: "print(1)",
                },
              ],
            },
          },
        ]}
        isStreaming={true}
      />,
    );

    expect(html).toContain("Run this next.");
    expect(html).toContain('data-streaming="true"');
    expect(html).toContain('data-sections="1"');
  });

  it("keeps fallback python fences inline with surrounding prose", async () => {
    const { TutorChatMessage } = await import("@/components/tutor-chat-message");

    const html = renderToStaticMarkup(
      <TutorChatMessage
        id="assistant-2"
        role="assistant"
        parts={[
          {
            type: "text",
            text:
              "Before code.\n\n```python\nprint('hello')\n```\n\nAfter code.",
            state: "done",
          },
        ]}
        isStreaming={false}
      />,
    );

    const beforeIndex = html.indexOf("Before code.");
    const pyodideIndex = html.indexOf('data-testid="pyodide"');
    const afterIndex = html.indexOf("After code.");

    expect(beforeIndex).toBeGreaterThanOrEqual(0);
    expect(pyodideIndex).toBeGreaterThan(beforeIndex);
    expect(afterIndex).toBeGreaterThan(pyodideIndex);
  });
});
