"use client";

import katex from "katex";
import { useMemo } from "react";

/** Inline KaTeX for strings passed as props (labels, node names). */
export function Tex({ children, display = false }: { children: string; display?: boolean }) {
  const html = useMemo(
    () =>
      katex.renderToString(children, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      }),
    [children, display],
  );
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
