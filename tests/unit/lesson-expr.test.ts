import { describe, expect, it } from "vitest";
import { evaluate, matchesNumber } from "@/lib/lessons/expr";

describe("evaluate", () => {
  it.each([
    ["5", 5],
    ["-8*4", -32],
    ["−8 × 4", -32],
    ["-8 . 4".replace(" . ", "*"), -32],
    ["3x4", 12],
    ["2(6-10)", -8],
    ["1/2", 0.5],
    ["2^3", 8],
    ["e^-1", Math.exp(-1)],
    ["(7-10)^2", 9],
    ["-2^2", -4],
    ["sqrt(16)", 4],
    ["2pi", 2 * Math.PI],
    [" 0.25 ", 0.25],
  ])("%s = %d", (src, expected) => {
    expect(evaluate(src)).toBeCloseTo(expected, 9);
  });

  it.each(["", "abc", "2+", "(1", "1/0", "alert(1)"])("rejects %j", (src) => {
    expect(evaluate(src)).toBeNull();
  });
});

describe("matchesNumber", () => {
  it("accepts small rounding differences", () => {
    expect(matchesNumber("0.731", 0.7310585786)).toBe(true);
    expect(matchesNumber("0.73", 0.7310585786, 0.01)).toBe(true);
    expect(matchesNumber("0.7", 0.7310585786)).toBe(false);
  });
});
