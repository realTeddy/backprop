// components/tutor-message-content.tsx
import { MarkdownMessage } from "@/components/markdown-message";

export function TutorMessageContent({
  text,
  isStreaming = false,
}: {
  text: string;
  isStreaming?: boolean;
}) {
  return (
    <MarkdownMessage
      text={text}
      isStreaming={isStreaming}
      allowMath={true}
      className="tutor-richtext"
    />
  );
}
