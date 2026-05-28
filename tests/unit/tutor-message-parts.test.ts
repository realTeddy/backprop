import { describe, expect, it } from "vitest";
import { splitTutorMessageParts } from "@/lib/ai/tutor-message-parts";
import { SHOW_PYODIDE_SECTIONS_PART_TYPE } from "@/lib/ai/tutor-inline-pyodide";

describe("splitTutorMessageParts", () => {
  it("keeps prose and flattens show_pyodide_sections tool output", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        { type: "text", text: "Try this in Python." },
        {
          type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
          state: "output-available",
          output: {
            sections: [
              {
                title: "Vector warm-up",
                instructions: "Run the dot product.",
                code: "print(1)",
              },
            ],
          },
        },
      ] as never,
    );

    expect(parsed.text).toContain("Try this in Python.");
    expect(parsed.pyodideSections).toHaveLength(1);
    expect(parsed.pyodideSections[0]?.title).toBe("Vector warm-up");
  });

  it("returns empty sections when no tool parts present", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [{ type: "text", text: "Hello!" }] as never,
    );

    expect(parsed.text).toBe("Hello!");
    expect(parsed.pyodideSections).toHaveLength(0);
  });

  it("extracts python fenced code blocks into fallback pyodide sections", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        {
          type: "text",
          text:
            "Try this:\n\n```python\nimport numpy as np\nv = np.array([2, 3])\nprint(v.shape)\n```\n\nTell me what shape you see.",
        },
      ] as never,
    );

    expect(parsed.pyodideSections).toEqual([
      {
        title: "Try it in Python",
        instructions: "Run this Python snippet.",
        code: "import numpy as np\nv = np.array([2, 3])\nprint(v.shape)",
        runLabel: "Run",
      },
    ]);
    expect(parsed.text).not.toContain("```python");
    expect(parsed.text).toContain("Try this:");
    expect(parsed.text).toContain("Tell me what shape you see.");
  });

  it("returns ordered blocks so fallback pyodide stays inline", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        {
          type: "text",
          text: "Before code.\n\n```python\nprint('hello')\n```\n\nAfter code.",
        },
      ] as never,
    );

    expect(parsed.blocks).toEqual([
      { type: "markdown", text: "Before code." },
      {
        type: "pyodide",
        sections: [
          {
            title: "Try it in Python",
            instructions: "Run this Python snippet.",
            code: "print('hello')",
            runLabel: "Run",
          },
        ],
      },
      { type: "markdown", text: "After code." },
    ]);
  });

  it("prefers explicit tool sections over python-fence fallback", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        {
          type: "text",
          text: "```python\nprint('markdown fallback')\n```",
        },
        {
          type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
          state: "output-available",
          output: {
            sections: [
              {
                title: "Structured section",
                instructions: "Run the structured version.",
                code: "print('tool output')",
              },
            ],
          },
        },
      ] as never,
    );

    expect(parsed.pyodideSections).toEqual([
      {
        title: "Structured section",
        instructions: "Run the structured version.",
        code: "print('tool output')",
      },
    ]);
    expect(parsed.text).toContain("```python");
  });

  it("drops malformed tool output and keeps text", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        { type: "text", text: "Here is some content." },
        {
          type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
          state: "output-available",
          output: { sections: [{ title: "", instructions: "", code: "" }] },
        },
      ] as never,
    );

    expect(parsed.text).toBe("Here is some content.");
    expect(parsed.pyodideSections).toHaveLength(0);
  });

  it("ignores tool parts that are not output-available", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        { type: "text", text: "Thinking…" },
        {
          type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
          state: "input-available",
          input: { sections: [] },
        },
      ] as never,
    );

    expect(parsed.text).toBe("Thinking…");
    expect(parsed.pyodideSections).toHaveLength(0);
  });

  it("concatenates multiple text parts", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        { type: "text", text: "Part one. " },
        { type: "text", text: "Part two." },
      ] as never,
    );

    expect(parsed.text).toBe("Part one. Part two.");
  });

  it("keeps non-python fences in markdown text", () => {
    const parsed = splitTutorMessageParts(
      "assistant",
      [
        {
          type: "text",
          text: "```javascript\nconsole.log('hello')\n```",
        },
      ] as never,
    );

    expect(parsed.pyodideSections).toHaveLength(0);
    expect(parsed.text).toContain("```javascript");
  });

  it("does not extract python fences from user messages", () => {
    const parsed = splitTutorMessageParts(
      "user",
      [
        {
          type: "text",
          text: "```python\nprint('my own code')\n```",
        },
      ] as never,
    );

    expect(parsed.pyodideSections).toHaveLength(0);
    expect(parsed.text).toContain("```python");
  });
});
