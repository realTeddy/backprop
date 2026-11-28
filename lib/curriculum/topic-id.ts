import type { Curriculum } from "./graph";

/**
 * Models occasionally decorate topic ids ("math/vectors-basics",
 * "math.matmul-shapes", "math_matrices-basics"). Map those back onto a real
 * curriculum id, or return null when nothing matches.
 */
export function normalizeTopicId(
  raw: string,
  curriculum: Curriculum,
): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (curriculum.byId.has(cleaned)) return cleaned;

  // Prefer the longest known id the decorated string ends with, as long as
  // the character before it is a separator (so "svd" does not match "xsvd").
  let best: string | null = null;
  for (const id of curriculum.byId.keys()) {
    if (!cleaned.endsWith(id)) continue;
    const before = cleaned.charAt(cleaned.length - id.length - 1);
    if (before && /[a-z0-9-]/.test(before)) continue;
    if (!best || id.length > best.length) best = id;
  }
  return best;
}

/** The topic itself plus every transitive prerequisite. */
export function topicWithAncestors(
  topicId: string,
  curriculum: Curriculum,
): Set<string> {
  const out = new Set<string>();
  const stack = [topicId];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const p of curriculum.byId.get(id)?.prerequisites ?? []) stack.push(p);
  }
  return out;
}
