/**
 * Computational-graph engine for lesson visuals: forward values, reverse-mode
 * gradients, and the per-edge "upstream × local" breakdown backprop is made of.
 * Pure data in, pure data out, so MDX can pass graph specs as plain props.
 */

export type Op =
  | "add"
  | "sub"
  | "mul"
  | "square"
  | "relu"
  | "sigmoid"
  | "tanh"
  | "exp"
  | "neg";

export type InputNodeSpec = {
  id: string;
  kind: "input";
  value: number;
  /** Display name, defaults to id. */
  label?: string;
  /** Constants (like the target y) get no gradient question. */
  constant?: boolean;
};

export type OpNodeSpec = {
  id: string;
  op: Op;
  inputs: string[];
  /** Name of the value this node produces, e.g. "z" or "L". */
  label?: string;
};

export type NodeSpec = InputNodeSpec | OpNodeSpec;

export type GraphEdge = {
  from: string;
  to: string;
  /** ∂to/∂from evaluated at the current values. */
  local: number;
  /** ∂L/∂to */
  upstream: number;
  /** upstream × local: this edge's share of ∂L/∂from. */
  contribution: number;
};

export type GraphRun = {
  order: string[];
  byId: Map<string, NodeSpec>;
  value: Map<string, number>;
  grad: Map<string, number>;
  edges: GraphEdge[];
  output: string;
  depth: Map<string, number>;
};

export const OP_SYMBOL: Record<Op, string> = {
  add: "+",
  sub: "−",
  mul: "×",
  square: "( )²",
  relu: "ReLU",
  sigmoid: "σ",
  tanh: "tanh",
  exp: "exp",
  neg: "−( )",
};

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function isInput(n: NodeSpec): n is InputNodeSpec {
  return (n as InputNodeSpec).kind === "input";
}

export function nodeLabel(n: NodeSpec): string {
  return n.label ?? n.id;
}

function forwardOp(op: Op, a: number[]): number {
  switch (op) {
    case "add":
      return a.reduce((s, v) => s + v, 0);
    case "sub":
      return a[0]! - a[1]!;
    case "mul":
      return a.reduce((s, v) => s * v, 1);
    case "square":
      return a[0]! * a[0]!;
    case "relu":
      return Math.max(0, a[0]!);
    case "sigmoid":
      return sigmoid(a[0]!);
    case "tanh":
      return Math.tanh(a[0]!);
    case "exp":
      return Math.exp(a[0]!);
    case "neg":
      return -a[0]!;
  }
}

/** ∂out/∂a[i] for one op, given its inputs a and output out. */
export function localDerivative(op: Op, a: number[], i: number, out: number): number {
  switch (op) {
    case "add":
      return 1;
    case "sub":
      return i === 0 ? 1 : -1;
    case "mul":
      return a.reduce((s, v, j) => (j === i ? s : s * v), 1);
    case "square":
      return 2 * a[0]!;
    case "relu":
      return a[0]! > 0 ? 1 : 0;
    case "sigmoid":
      return out * (1 - out);
    case "tanh":
      return 1 - out * out;
    case "exp":
      return out;
    case "neg":
      return -1;
  }
}

/** How the local derivative is computed, for explanations ("2·z", "x", …). */
export function localFormula(node: OpNodeSpec, i: number, byId: Map<string, NodeSpec>): string {
  const name = (id: string) => nodeLabel(byId.get(id)!);
  const a = node.inputs;
  switch (node.op) {
    case "add":
      return "1";
    case "sub":
      return i === 0 ? "1" : "−1";
    case "mul":
      return a.filter((_, j) => j !== i).map(name).join("·") || "1";
    case "square":
      return `2·${name(a[0]!)}`;
    case "relu":
      return `(${name(a[0]!)} > 0 ? 1 : 0)`;
    case "sigmoid":
      return `${nodeLabel(node)}(1−${nodeLabel(node)})`;
    case "tanh":
      return `1−${nodeLabel(node)}²`;
    case "exp":
      return nodeLabel(node);
    case "neg":
      return "−1";
  }
}

export function runGraph(
  nodes: NodeSpec[],
  overrides: Record<string, number> = {},
  outputId?: string,
): GraphRun {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const value = new Map<string, number>();
  const depth = new Map<string, number>();
  const order: string[] = [];

  for (const n of nodes) {
    if (isInput(n)) {
      value.set(n.id, overrides[n.id] ?? n.value);
      depth.set(n.id, 0);
    } else {
      for (const p of n.inputs) {
        if (!value.has(p)) {
          throw new Error(`graph node "${n.id}" uses "${p}" before it is defined`);
        }
      }
      const a = n.inputs.map((p) => value.get(p)!);
      value.set(n.id, forwardOp(n.op, a));
      depth.set(n.id, 1 + Math.max(...n.inputs.map((p) => depth.get(p)!)));
    }
    order.push(n.id);
  }

  const output = outputId ?? nodes[nodes.length - 1]!.id;
  const grad = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  grad.set(output, 1);
  const edges: GraphEdge[] = [];

  for (let k = order.length - 1; k >= 0; k--) {
    const n = byId.get(order[k]!)!;
    if (isInput(n)) continue;
    const a = n.inputs.map((p) => value.get(p)!);
    const out = value.get(n.id)!;
    const upstream = grad.get(n.id)!;
    n.inputs.forEach((p, i) => {
      const local = localDerivative(n.op, a, i, out);
      const contribution = upstream * local;
      grad.set(p, grad.get(p)! + contribution);
      edges.push({ from: p, to: n.id, local, upstream, contribution });
    });
  }

  // Inputs feeding deep nodes look better one column before their consumer.
  for (const n of nodes) {
    if (!isInput(n)) continue;
    const consumers = nodes.filter((m) => !isInput(m) && m.inputs.includes(n.id));
    if (consumers.length) {
      depth.set(n.id, Math.min(...consumers.map((c) => depth.get(c.id)!)) - 1);
    }
  }

  return { order, byId, value, grad, edges, output, depth };
}

/** Round for display: integers stay integers, others get up to 3 decimals. */
export function fmt(v: number): string {
  if (Object.is(v, -0)) v = 0;
  if (Number.isInteger(v)) return String(v);
  return String(Math.round(v * 1000) / 1000);
}
