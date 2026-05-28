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
const allPlugins = { code, math };
const codeOnlyPlugins = { code };
const mathOnlyPlugins = { math };

// Plain code block components (no streamdown enhancements)
const plainComponents = {
  pre: (props: React.HTMLAttributes<HTMLPreElement>) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { node, ...rest } = props as React.HTMLAttributes<HTMLPreElement> & { node?: unknown };
    return <pre {...rest} />;
  },
  code: (props: React.HTMLAttributes<HTMLElement>) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { node, inline, ...rest } = props as React.HTMLAttributes<HTMLElement> & { node?: unknown; inline?: boolean };
    return <code {...rest} />;
  },
};

export type MarkdownMessageProps = {
  text: string;
  isStreaming?: boolean;
  allowMath?: boolean;
  allowCodeHighlighting?: boolean;
  className?: string;
};

function PureMarkdownMessage({
  text,
  isStreaming = false,
  allowMath = true,
  allowCodeHighlighting = true,
  className,
}: MarkdownMessageProps) {
  const normalized = useMemo(
    () => (allowMath ? normalizeMessageMarkdown(text) : text),
    [allowMath, text],
  );

  const plugins = useMemo(() => {
    if (allowMath && allowCodeHighlighting) return allPlugins;
    if (allowMath) return mathOnlyPlugins;
    if (allowCodeHighlighting) return codeOnlyPlugins;
    return {};
  }, [allowMath, allowCodeHighlighting]);

  return (
    <div className={className} data-streaming={isStreaming ? "true" : "false"}>
      <Streamdown
        mode={isStreaming ? "streaming" : "static"}
        plugins={plugins}
        components={allowCodeHighlighting ? undefined : plainComponents}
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
    prev.allowCodeHighlighting === next.allowCodeHighlighting &&
    prev.className === next.className,
);
