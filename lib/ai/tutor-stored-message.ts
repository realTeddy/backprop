import type { UIMessage } from "ai";
import { z } from "zod";

const storedTutorMessageEnvelopeSchema = z.object({
  version: z.literal(1),
  parts: z.array(z.object({ type: z.string() }).passthrough()),
});

function extractPlaintext(parts: UIMessage["parts"]): string {
  return parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("");
}

export function serializeStoredTutorMessage(parts: UIMessage["parts"]): string {
  return JSON.stringify({
    version: 1,
    parts,
  });
}

export function deserializeStoredTutorMessage(value: string): {
  plaintext: string;
  parts: UIMessage["parts"];
} {
  try {
    const parsed = storedTutorMessageEnvelopeSchema.safeParse(JSON.parse(value));
    if (parsed.success) {
      const parts = parsed.data.parts as UIMessage["parts"];
      return {
        plaintext: extractPlaintext(parts),
        parts,
      };
    }
  } catch {
    // Legacy rows stored plain text directly; fall through to text-only parts.
  }

  return {
    plaintext: value,
    parts: [{ type: "text", text: value, state: "done" }],
  };
}
