"use client";

import "mafs/core.css";
import { useState } from "react";
import { Coordinates, Line, Mafs, Plot, Point, Theme, useMovablePoint } from "mafs";
import { fmt } from "@/lib/lessons/graph";
import { Tex } from "@/components/lessons/tex";

/** Activation functions and their derivatives, by name (props must be serializable). */
const ACT = {
  relu: { f: (z: number) => Math.max(0, z), d: (z: number) => (z > 0 ? 1 : 0), tex: "\\mathrm{ReLU}(z)" },
  sigmoid: {
    f: (z: number) => 1 / (1 + Math.exp(-z)),
    d: (z: number) => {
      const s = 1 / (1 + Math.exp(-z));
      return s * (1 - s);
    },
    tex: "\\sigma(z)",
  },
  tanh: { f: Math.tanh, d: (z: number) => 1 - Math.tanh(z) ** 2, tex: "\\tanh(z)" },
  square: { f: (z: number) => z * z, d: (z: number) => 2 * z, tex: "z^2" },
  identity: { f: (z: number) => z, d: () => 1, tex: "z" },
} as const;
export type ActivationName = keyof typeof ACT;

/**
 * Drag a point along an activation curve; the tangent line shows the local
 * derivative (the factor this link contributes to the chain).
 */
export function ActivationPlot({
  fn,
  start = 1,
  showDerivative = false,
  range = 5,
}: {
  fn: ActivationName;
  start?: number;
  showDerivative?: boolean;
  range?: number;
}) {
  const act = ACT[fn];
  const point = useMovablePoint([start, act.f(start)], {
    constrain: ([x]) => {
      const cx = Math.max(-range, Math.min(range, x));
      return [cx, act.f(cx)];
    },
    color: Theme.indigo,
  });
  const z = point.x;
  const slope = act.d(z);
  const yMax = fn === "square" ? range * range : fn === "relu" || fn === "identity" ? range : 1.2;
  const yMin = fn === "tanh" || fn === "identity" ? -yMax : -0.4;

  return (
    <figure className="not-prose my-6 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
      <div className="lesson-mafs">
        <Mafs height={280} viewBox={{ x: [-range, range], y: [yMin, yMax], padding: 0.2 }} preserveAspectRatio={false} pan={false}>
          <Coordinates.Cartesian xAxis={{ lines: 1 }} yAxis={{ lines: fn === "square" ? 5 : fn === "relu" || fn === "identity" ? 1 : 0.5 }} />
          {showDerivative && <Plot.OfX y={act.d} color={Theme.orange} opacity={0.6} style="dashed" />}
          <Plot.OfX y={act.f} color={Theme.blue} weight={3} />
          <Line.PointSlope point={[z, act.f(z)]} slope={slope} color={Theme.orange} opacity={0.9} />
          {point.element}
        </Mafs>
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-neutral-200 bg-neutral-50 px-4 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900">
        <span>
          <Tex>{`z = ${fmt(z)}`}</Tex>
        </span>
        <span>
          <Tex>{`${act.tex} = ${fmt(act.f(z))}`}</Tex>
        </span>
        <span className="font-medium text-orange-600 dark:text-orange-400">
          slope <Tex>{`= ${fmt(slope)}`}</Tex>
        </span>
        <span className="text-xs text-neutral-500">Drag the dot.{showDerivative ? " Dashed: the derivative curve." : ""}</span>
      </figcaption>
    </figure>
  );
}

/**
 * The loss of one neuron as a function of its weight, with the other values
 * fixed: z = w·x + b, a = act(z), L = (a − y)². The tangent's slope at w is
 * ∂L/∂w, and the chain rule computes it from three local factors.
 */
export function NudgeLab({
  x = 4,
  b = 2,
  y = 10,
  w = 1,
  activation = "identity",
  range = 4,
}: {
  x?: number;
  b?: number;
  y?: number;
  w?: number;
  activation?: ActivationName;
  range?: number;
}) {
  const act = ACT[activation];
  const L = (wv: number) => (act.f(wv * x + b) - y) ** 2;
  const point = useMovablePoint([w, L(w)], {
    constrain: ([px]) => {
      const cx = Math.max(-range, Math.min(range, Math.round(px * 10) / 10));
      return [cx, L(cx)];
    },
    color: Theme.indigo,
  });
  const [nudge, setNudge] = useState<number | null>(null);

  const wv = point.x;
  const z = wv * x + b;
  const a = act.f(z);
  const dLda = 2 * (a - y);
  const dadz = act.d(z);
  const dzdw = x;
  const grad = dLda * dadz * dzdw;

  // Sample the curve to frame it.
  let yMax = 0;
  for (let t = -range; t <= range; t += range / 50) yMax = Math.max(yMax, L(t));
  yMax = Math.min(yMax, 400);

  const eps = 0.1;
  const actual = L(wv + eps) - L(wv);
  const predicted = grad * eps;
  const hasAct = activation !== "identity";

  return (
    <figure className="not-prose my-6 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
      <div className="lesson-mafs">
        <Mafs height={300} viewBox={{ x: [-range, range], y: [-yMax * 0.08, yMax * 1.05] }} preserveAspectRatio={false} pan={false}>
          <Coordinates.Cartesian xAxis={{ lines: 1, labels: (n) => (Number.isInteger(n) ? String(n) : "") }} yAxis={{ lines: yMax > 100 ? 50 : yMax > 20 ? 10 : 2 }} />
          <Plot.OfX y={L} color={Theme.blue} weight={3} />
          <Line.PointSlope point={[wv, L(wv)]} slope={grad} color={Theme.orange} />
          {nudge !== null && <Point x={wv + eps} y={L(wv + eps)} color={Theme.green} />}
          {point.element}
        </Mafs>
      </div>
      <div className="space-y-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 text-sm dark:border-neutral-800 dark:bg-neutral-900">
        <p className="text-xs text-neutral-500">
          Loss <Tex>L</Tex> against the weight <Tex>w</Tex> (with <Tex>{`x=${x},\\ b=${b},\\ y=${y}`}</Tex>). Drag the dot along the curve.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Tex>{`w = ${fmt(wv)}`}</Tex>
          <Tex>{`z = ${fmt(z)}`}</Tex>
          {hasAct && <Tex>{`a = ${fmt(a)}`}</Tex>}
          <Tex>{`L = ${fmt(L(wv))}`}</Tex>
        </div>
        <div className="overflow-x-auto text-orange-700 dark:text-orange-300">
          <Tex>
            {hasAct
              ? `\\frac{\\partial L}{\\partial w} = \\underbrace{${fmt(dLda)}}_{\\partial L/\\partial a} \\cdot \\underbrace{${fmt(dadz)}}_{\\partial a/\\partial z} \\cdot \\underbrace{${fmt(dzdw)}}_{\\partial z/\\partial w} = ${fmt(grad)}`
              : `\\frac{\\partial L}{\\partial w} = \\underbrace{${fmt(dLda)}}_{\\partial L/\\partial z} \\cdot \\underbrace{${fmt(dzdw)}}_{\\partial z/\\partial w} = ${fmt(grad)} \\;=\\; \\text{slope of the orange line}`}
          </Tex>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setNudge((n) => (n === null ? eps : null))}
            className="rounded-md border border-emerald-500 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
          >
            {nudge === null ? `Nudge w by +${eps}` : "Hide nudge"}
          </button>
          {nudge !== null && (
            <span className="text-xs">
              <Tex>{`\\Delta L_{\\text{actual}} = ${fmt(actual)}`}</Tex>
              {"  vs  "}
              <Tex>{`\\frac{\\partial L}{\\partial w}\\cdot ${eps} = ${fmt(predicted)}`}</Tex>
              <span className="ml-2 text-neutral-500">(close, because the curve is nearly straight up close)</span>
            </span>
          )}
        </div>
      </div>
    </figure>
  );
}
