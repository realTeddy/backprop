import { describe, expect, it } from "vitest";
import { SHOW_PYODIDE_SECTIONS_PART_TYPE } from "@/lib/ai/tutor-inline-pyodide";

describe("stored tutor messages", () => {
  it("round-trips structured assistant parts through storage", async () => {
    const {
      deserializeStoredTutorMessage,
      serializeStoredTutorMessage,
    } = await import("@/lib/ai/tutor-stored-message");

    const parts = [
      { type: "text", text: "Use the runnable section below.", state: "done" },
      {
        type: SHOW_PYODIDE_SECTIONS_PART_TYPE,
        state: "output-available",
        output: {
          sections: [
            {
              title: "Vector warm-up",
              instructions: "Run the dot product.",
              code: "import numpy as np\nv = np.array([2, 3])\nprint(v.shape)",
            },
          ],
        },
      },
    ] as const;

    const serialized = serializeStoredTutorMessage(parts as never);
    const parsed = deserializeStoredTutorMessage(serialized);

    expect(parsed).toEqual({
      plaintext: "Use the runnable section below.",
      parts,
    });
  });

  it("treats legacy plaintext as a single text part", async () => {
    const { deserializeStoredTutorMessage } = await import(
      "@/lib/ai/tutor-stored-message"
    );

    expect(deserializeStoredTutorMessage("A vector is an ordered list.")).toEqual({
      plaintext: "A vector is an ordered list.",
      parts: [{ type: "text", text: "A vector is an ordered list.", state: "done" }],
    });
  });
});
