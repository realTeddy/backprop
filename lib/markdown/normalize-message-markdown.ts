export function normalizeMessageMarkdown(text: string): string {
  return text
    .replace(/\\\[((?:.|\r?\n)+?)\\\]/g, (_, math: string) => `$$${math}$$`)
    .replace(/\\\(((?:.|\r?\n)+?)\\\)/g, (_, math: string) => `$${math}$`);
}
