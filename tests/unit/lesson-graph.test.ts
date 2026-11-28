import { describe, expect, it } from "vitest";
import { runGraph, type NodeSpec } from "@/lib/lessons/graph";

// z = w*x + b, L = (z - y)^2 with the learner's August numbers.
const neuron: NodeSpec[] = [
  { id: "w", kind: "input", value: 1 },
  { id: "x", kind: "input", value: 4 },
  { id: "b", kind: "input", value: 2 },
  { id: "y", kind: "input", value: 10, constant: true },
  { id: "wx", op: "mul", inputs: ["w", "x"] },
  { id: "z", op: "add", inputs: ["wx", "b"] },
  { id: "d", op: "sub", inputs: ["z", "y"] },
  { id: "L", op: "square", inputs: ["d"] },
];

describe("runGraph", () => {
  it("computes forward values and gradients", () => {
    const r = runGraph(neuron);
    expect(r.value.get("z")).toBe(6);
    expect(r.value.get("L")).toBe(16);
    expect(r.grad.get("z")).toBe(-8);
    expect(r.grad.get("w")).toBe(-32);
    expect(r.grad.get("x")).toBe(-8);
    expect(r.grad.get("b")).toBe(-8);
  });

  it("applies overrides", () => {
    const r = runGraph(neuron, { w: 2, x: 5, b: -1, y: 8 });
    expect(r.value.get("L")).toBe(1);
    expect(r.grad.get("w")).toBe(10);
  });

  it("sums gradients over fan-out paths", () => {
    // f = x*y + x  ->  df/dx = y + 1
    const r = runGraph([
      { id: "x", kind: "input", value: 3 },
      { id: "y", kind: "input", value: 5 },
      { id: "xy", op: "mul", inputs: ["x", "y"] },
      { id: "f", op: "add", inputs: ["xy", "x"] },
    ]);
    expect(r.grad.get("x")).toBe(6);
    expect(r.edges.filter((e) => e.from === "x")).toHaveLength(2);
  });

  it("handles relu and sigmoid", () => {
    const relu = runGraph([
      { id: "z", kind: "input", value: -1 },
      { id: "a", op: "relu", inputs: ["z"] },
    ]);
    expect(relu.grad.get("z")).toBe(0);
    const sig = runGraph([
      { id: "z", kind: "input", value: 0 },
      { id: "a", op: "sigmoid", inputs: ["z"] },
    ]);
    expect(sig.value.get("a")).toBe(0.5);
    expect(sig.grad.get("z")).toBe(0.25);
  });

  it("rejects nodes used before definition", () => {
    expect(() => runGraph([{ id: "a", op: "relu", inputs: ["z"] }])).toThrow();
  });
});
