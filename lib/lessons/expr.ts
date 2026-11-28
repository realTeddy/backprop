/**
 * Tiny, safe arithmetic evaluator for learner answers.
 *
 * Accepts numbers, + - * / ^, parentheses, unary minus, the multiplication
 * signs × · x (between numbers), constants pi and e, and a few functions
 * (exp, ln, log, sqrt, sin, cos, tanh). So "-8*4", "−8 × 4", "2(6-10)",
 * "1/2" and "e^-1" all work. Returns null for anything it can't parse.
 */

type Token =
  | { t: "num"; v: number }
  | { t: "op"; v: string }
  | { t: "id"; v: string }
  | { t: "(" }
  | { t: ")" };

const FUNCS: Record<string, (x: number) => number> = {
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tanh: Math.tanh,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

function tokenize(src: string): Token[] | null {
  const s = src
    .replace(/[−–—]/g, "-")
    .replace(/[×·∙⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/\s+/g, "")
    .toLowerCase();
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j]!)) j++;
      const v = Number(s.slice(i, j));
      if (Number.isNaN(v)) return null;
      out.push({ t: "num", v });
      i = j;
    } else if (/[a-z]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-z]/.test(s[j]!)) j++;
      const word = s.slice(i, j);
      // "x" between two operands means multiply (3x4).
      if (word === "x") out.push({ t: "op", v: "*" });
      else out.push({ t: "id", v: word });
      i = j;
    } else if ("+-*/^".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else if (c === "(") {
      out.push({ t: "(" });
      i++;
    } else if (c === ")") {
      out.push({ t: ")" });
      i++;
    } else {
      return null;
    }
  }
  return out;
}

/** Recursive-descent parser: expr := term (('+'|'-') term)* ... */
export function evaluate(src: string): number | null {
  const parsed = tokenize(src);
  if (!parsed || parsed.length === 0) return null;
  const tokens: Token[] = parsed;
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v: string) => {
    const tk = peek();
    return tk?.t === "op" && tk.v === v;
  };

  function primary(): number {
    const tk = tokens[pos++];
    if (!tk) throw new Error("eof");
    if (tk.t === "num") return tk.v;
    if (tk.t === "(") {
      const v = expr();
      if (tokens[pos++]?.t !== ")") throw new Error(")");
      return v;
    }
    if (tk.t === "id") {
      if (tk.v in CONSTS) return CONSTS[tk.v]!;
      const fn = FUNCS[tk.v];
      if (fn) return fn(unary());
    }
    throw new Error("bad token");
  }
  // Implicit multiplication: 2(3) or (2)(3) or 2pi
  function implicit(): number {
    let v = primary();
    for (;;) {
      const tk = peek();
      if (tk && (tk.t === "(" || tk.t === "id")) {
        v *= primary();
      } else break;
    }
    return v;
  }
  function power(): number {
    const base = implicit();
    if (isOp("^")) {
      pos++;
      return base ** unary(); // right-associative, allows e^-1
    }
    return base;
  }
  function unary(): number {
    if (isOp("-")) {
      pos++;
      return -unary();
    }
    if (isOp("+")) {
      pos++;
      return unary();
    }
    return power();
  }
  function term(): number {
    let v = unary();
    while (isOp("*") || isOp("/")) {
      const op = (tokens[pos++] as { v: string }).v;
      const r = unary();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[pos++] as { v: string }).v;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }

  try {
    const v = expr();
    if (pos !== tokens.length || !Number.isFinite(v)) return null;
    return v;
  } catch {
    return null;
  }
}

/** True when `input` evaluates to within tolerance of `expected`. */
export function matchesNumber(
  input: string,
  expected: number,
  tolerance?: number,
): boolean {
  const v = evaluate(input);
  if (v === null) return false;
  const tol = tolerance ?? Math.max(1e-6, Math.abs(expected) * 1e-3);
  return Math.abs(v - expected) <= tol;
}
