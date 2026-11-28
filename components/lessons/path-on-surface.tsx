"use client";

import { useEffect, useMemo, useState } from "react";
import { fmt } from "@/lib/lessons/graph";
import { Tex } from "@/components/lessons/tex";

type Surface = {
  f: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;
  fy: (x: number, y: number) => number;
  tex: string;
};
type Path = {
  x: (t: number) => number;
  y: (t: number) => number;
  dx: (t: number) => number;
  dy: (t: number) => number;
  tex: string;
  tMax: number;
};

const SURFACES: Record<string, Surface> = {
  bowl: { f: (x, y) => x * x + y * y, fx: (x) => 2 * x, fy: (_x, y) => 2 * y, tex: "f(x,y) = x^2 + y^2" },
  saddle: { f: (x, y) => x * y, fx: (_x, y) => y, fy: (x) => x, tex: "f(x,y) = xy" },
  ramp: { f: (x, y) => x * x + 3 * y, fx: (x) => 2 * x, fy: () => 3, tex: "f(x,y) = x^2 + 3y" },
};

const PATHS: Record<string, Path> = {
  circle: {
    x: (t) => 2 * Math.cos(t),
    y: (t) => 2 * Math.sin(t),
    dx: (t) => -2 * Math.sin(t),
    dy: (t) => 2 * Math.cos(t),
    tex: "x(t) = 2\\cos t,\\ y(t) = 2\\sin t",
    tMax: 2 * Math.PI,
  },
  line: {
    x: (t) => t - 1.5,
    y: (t) => 0.5 * t - 1,
    dx: () => 1,
    dy: () => 0.5,
    tex: "x(t) = t - 1.5,\\ y(t) = 0.5t - 1",
    tMax: 3,
  },
  parabola: {
    x: (t) => t - 1.5,
    y: (t) => (t - 1.5) ** 2 - 1,
    dx: () => 1,
    dy: (t) => 2 * (t - 1.5),
    tex: "x(t) = t - 1.5,\\ y(t) = (t-1.5)^2 - 1",
    tMax: 3,
  },
};

const R = 3; // map shows [-R, R]²
const SIZE = 300;
// Rounded so server and browser render identical SVG (avoids hydration drift).
const r2 = (v: number) => Math.round(v * 100) / 100;
const toPx = (v: number) => r2(((v + R) / (2 * R)) * SIZE);
const toPy = (v: number) => r2(SIZE - ((v + R) / (2 * R)) * SIZE);

function arrow(x1: number, y1: number, x2: number, y2: number) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const h = 8;
  return `M${x1},${y1} L${x2},${y2} M${x2},${y2} L${r2(x2 - h * Math.cos(ang - 0.4))},${r2(y2 - h * Math.sin(ang - 0.4))} M${x2},${y2} L${r2(x2 - h * Math.cos(ang + 0.4))},${r2(y2 - h * Math.sin(ang + 0.4))}`;
}

/**
 * f(x(t), y(t)): a point moves along a path over a surface. The rate of
 * change of f is ∂f/∂x·dx/dt + ∂f/∂y·dy/dt — the gradient dotted with the
 * velocity. Both contributions are drawn as bars that add up to df/dt.
 */
export function PathOnSurface({
  surface = "bowl",
  path = "line",
  t: t0 = 1,
}: {
  surface?: keyof typeof SURFACES;
  path?: keyof typeof PATHS;
  t?: number;
}) {
  const S = SURFACES[surface]!;
  const P = PATHS[path]!;
  const [t, setT] = useState(t0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((v) => {
        const nv = v + dt * (P.tMax / 8);
        return nv > P.tMax ? 0 : nv;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, P.tMax]);

  const { cells, fMin, fMax } = useMemo(() => {
    const n = 30;
    const out: Array<{ x: number; y: number; v: number }> = [];
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = -R + ((i + 0.5) * 2 * R) / n;
        const y = -R + ((j + 0.5) * 2 * R) / n;
        const v = S.f(x, y);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
        out.push({ x, y, v });
      }
    }
    return { cells: out, fMin: lo, fMax: hi };
  }, [S]);

  const pathPts = useMemo(() => {
    const pts: string[] = [];
    for (let k = 0; k <= 80; k++) {
      const tt = (k / 80) * P.tMax;
      pts.push(`${toPx(P.x(tt))},${toPy(P.y(tt))}`);
    }
    return pts.join(" ");
  }, [P]);

  const x = P.x(t);
  const y = P.y(t);
  const fx = S.fx(x, y);
  const fy = S.fy(x, y);
  const dx = P.dx(t);
  const dy = P.dy(t);
  const term1 = fx * dx;
  const term2 = fy * dy;
  const total = term1 + term2;

  // f(t) series for the small chart
  const series = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (let k = 0; k <= 100; k++) {
      const tt = (k / 100) * P.tMax;
      pts.push([tt, S.f(P.x(tt), P.y(tt))]);
    }
    return pts;
  }, [P, S]);
  const sMin = Math.min(...series.map((p) => p[1]));
  const sMax = Math.max(...series.map((p) => p[1]));
  const CW = 300;
  const CH = 130;
  const cx = (tt: number) => 30 + (tt / P.tMax) * (CW - 40);
  const cy = (v: number) => CH - 20 - ((v - sMin) / (sMax - sMin || 1)) * (CH - 35);
  const slopePx = (total * (CH - 35)) / (sMax - sMin || 1) / ((CW - 40) / P.tMax);
  const fNow = S.f(x, y);

  const barScale = 45 / Math.max(1, Math.abs(term1), Math.abs(term2), Math.abs(total));

  const scaleArrow = 0.35;
  return (
    <figure className="not-prose my-6 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 dark:border-neutral-800 dark:bg-neutral-900/40">
      <div className="mb-2 flex flex-wrap gap-x-6 text-sm">
        <Tex>{S.tex}</Tex>
        <Tex>{P.tex}</Tex>
      </div>
      <div className="flex flex-col gap-4 md:flex-row">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full max-w-[320px] rounded-lg" role="img" aria-label="Surface heatmap with path">
          {cells.map((c, i) => {
            const u = (c.v - fMin) / (fMax - fMin || 1);
            return (
              <rect
                key={i}
                x={toPx(c.x) - SIZE / 60}
                y={toPy(c.y) - SIZE / 60}
                width={SIZE / 30 + 0.5}
                height={SIZE / 30 + 0.5}
                fill={`hsl(${250 - u * 210} 70% ${35 + u * 25}%)`}
                opacity={0.75}
              />
            );
          })}
          <line x1={toPx(0)} y1={0} x2={toPx(0)} y2={SIZE} stroke="white" strokeOpacity={0.3} />
          <line x1={0} y1={toPy(0)} x2={SIZE} y2={toPy(0)} stroke="white" strokeOpacity={0.3} />
          <polyline points={pathPts} fill="none" stroke="white" strokeWidth={2} strokeDasharray="5 4" />
          <path d={arrow(toPx(x), toPy(y), toPx(x + fx * scaleArrow), toPy(y + fy * scaleArrow))} stroke="#fb923c" strokeWidth={3} fill="none" />
          <path d={arrow(toPx(x), toPy(y), toPx(x + dx * scaleArrow * 1.5), toPy(y + dy * scaleArrow * 1.5))} stroke="#4ade80" strokeWidth={3} fill="none" />
          <circle cx={toPx(x)} cy={toPy(y)} r={6} fill="white" stroke="black" strokeWidth={1.5} />
        </svg>

        <div className="flex-1 space-y-3 text-sm">
          <div className="flex flex-wrap gap-x-4 text-xs">
            <span className="text-orange-500">━ gradient ∇f = (∂f/∂x, ∂f/∂y)</span>
            <span className="text-green-500">━ velocity (dx/dt, dy/dt)</span>
          </div>
          <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
            <Tex>{`\\tfrac{\\partial f}{\\partial x}\\tfrac{dx}{dt} = ${fmt(fx)}\\cdot${dx < 0 ? `(${fmt(dx)})` : fmt(dx)}`}</Tex>
            <Bar value={term1} scale={barScale} color="bg-sky-500" />
            <Tex>{`\\tfrac{\\partial f}{\\partial y}\\tfrac{dy}{dt} = ${fmt(fy)}\\cdot${dy < 0 ? `(${fmt(dy)})` : fmt(dy)}`}</Tex>
            <Bar value={term2} scale={barScale} color="bg-violet-500" />
            <span className="font-semibold">
              <Tex>{`\\tfrac{df}{dt} = ${fmt(term1)} + ${term2 < 0 ? `(${fmt(term2)})` : fmt(term2)}`}</Tex>
            </span>
            <Bar value={total} scale={barScale} color="bg-orange-500" />
          </div>

          <svg viewBox={`0 0 ${CW} ${CH}`} className="w-full max-w-[340px]" role="img" aria-label="f along the path">
            <text x={4} y={12} className="fill-neutral-500 text-[10px]">f(x(t), y(t))</text>
            <polyline
              points={series.map(([tt, v]) => `${r2(cx(tt))},${r2(cy(v))}`).join(" ")}
              fill="none"
              className="stroke-sky-500"
              strokeWidth={2}
            />
            <line
              x1={cx(t) - 40}
              y1={cy(fNow) + slopePx * 40}
              x2={cx(t) + 40}
              y2={cy(fNow) - slopePx * 40}
              className="stroke-orange-500"
              strokeWidth={2}
            />
            <circle cx={cx(t)} cy={cy(fNow)} r={4} className="fill-white stroke-neutral-900" />
            <line x1={30} y1={CH - 20} x2={CW - 10} y2={CH - 20} className="stroke-neutral-400" />
            <text x={CW - 14} y={CH - 6} className="fill-neutral-500 text-[10px]">t</text>
          </svg>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="rounded-md border border-neutral-300 px-3 py-1 dark:border-neutral-700"
        >
          {playing ? "Pause" : "Play"}
        </button>
        <span className="font-mono text-xs">t = {fmt(t)}</span>
        <input
          type="range"
          min={0}
          max={P.tMax}
          step={0.01}
          value={t}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
          className="flex-1 accent-indigo-600"
        />
      </div>
    </figure>
  );
}

function Bar({ value, scale, color }: { value: number; scale: number; color: string }) {
  const w = Math.abs(value) * scale;
  return (
    <div className="relative h-4 w-full">
      <div className="absolute inset-y-0 left-1/2 w-px bg-neutral-400" />
      <div
        className={`absolute inset-y-0 rounded ${color} transition-all`}
        style={value >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
      />
    </div>
  );
}
