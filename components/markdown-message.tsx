// components/markdown-message.tsx
"use client";

import { memo, useMemo } from "react";
import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { Streamdown } from "streamdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { normalizeMessageMarkdown } from "@/lib/markdown/normalize-message-markdown";

const math = createMathPlugin({ singleDollarTextMath: true });
const streamdownPlugins = { code, math };
const codeOnlyPlugins = { code };

export type MarkdownMessageProps = {
  text: string;
  isStreaming?: boolean;
  allowMath?: boolean;
  className?: string;
};

function PureMarkdownMessage({
  text,
  isStreaming = false,
  allowMath = true,
  className,
}: MarkdownMessageProps) {
  const normalized = useMemo(
    () => (allowMath ? normalizeMessageMarkdown(text) : text),
    [allowMath, text],
  );

  return (
    <div className={className} data-streaming={isStreaming ? "true" : "false"}>
      <Streamdown
        mode={isStreaming ? "streaming" : "static"}
        plugins={allowMath ? streamdownPlugins : codeOnlyPlugins}
        remarkPlugins={[remarkGfm, remarkBreaks]}
      >
        {normalized}
      </Streamdown>
    </div>
  );
}

export const MarkdownMessage = memo(
  PureMarkdownMessage,
  (prev, next) =>
    prev.text === next.text &&
    prev.isStreaming === next.isStreaming &&
    prev.allowMath === next.allowMath &&
    prev.className === next.className,
);
