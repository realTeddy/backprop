import type { UIMessage } from "ai";
import {
  tutorPyodideSectionsPayloadSchema,
  type TutorPyodideSection,
  SHOW_PYODIDE_SECTIONS_PART_TYPE,
} from "@/lib/ai/tutor-inline-pyodide";

const PYTHON_FENCE_RE = /```python\r?\n([\s\S]*?)```/g;

function extractText(parts: UIMessage["parts"]): string {
  return parts
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function extractExplicitPyodideSections(
  parts: UIMessage["parts"],
): TutorPyodideSection[] {
  return parts.flatMap((part) => {
    if (part.type !== SHOW_PYODIDE_SECTIONS_PART_TYPE || part.state !== "output-available") {
      return [];
    }
    const parsed = tutorPyodideSectionsPayloadSchema.safeParse(part.output);
    return parsed.success ? parsed.data.sections : [];
  });
}

function extractFallbackPythonSections(text: string): {
  text: string;
  pyodideSections: TutorPyodideSection[];
} {
  const matches = [...text.matchAll(PYTHON_FENCE_RE)];
  if (matches.length === 0) {
    return { text, pyodideSections: [] };
  }

  const pyodideSections = matches.map((match) => ({
    title: "Try it in Python",
    instructions: "Run this Python snippet.",
    code: match[1]?.trim() ?? "",
    runLabel: "Run",
  }));

  const cleanedText = text.replace(PYTHON_FENCE_RE, "").replace(/\n{3,}/g, "\n\n").trim();

  return { text: cleanedText, pyodideSections };
}

export function splitTutorMessageParts(
  role: UIMessage["role"],
  parts: UIMessage["parts"],
): {
  text: string;
  pyodideSections: TutorPyodideSection[];
} {
  const text = extractText(parts);
  const pyodideSections = extractExplicitPyodideSections(parts);

  if (role !== "assistant" || pyodideSections.length > 0) {
    return { text, pyodideSections };
  }

  const fallback = extractFallbackPythonSections(text);

  return fallback;
}
