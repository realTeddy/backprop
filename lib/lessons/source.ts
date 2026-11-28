/** Split lesson MDX source into its <Step> blocks (for the help route and reports). */
export function splitLessonSteps(source: string): Array<{ title: string | null; body: string }> {
  const out: Array<{ title: string | null; body: string }> = [];
  const re = /<Step\b([^>]*)>([\s\S]*?)<\/Step>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    const title = /title=(?:"([^"]*)"|'([^']*)')/.exec(m[1] ?? "");
    out.push({ title: title ? (title[1] ?? title[2] ?? null) : null, body: m[2]!.trim() });
  }
  return out;
}
