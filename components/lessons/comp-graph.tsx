"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fmt,
  isInput,
  nodeLabel,
  OP_SYMBOL,
  runGraph,
  type GraphRun,
  type NodeSpec,
  type OpNodeSpec,
} from "@/lib/lessons/graph";
import { matchesNumber } from "@/lib/lessons/expr";
import { Tex } from "@/components/lessons/tex";
import { ExerciseUIProvider, useExerciseCore } from "@/components/lessons/runtime";

/**
 * Interactive computational graph.
 *
 *  - Explore (default): step forward through the values, then backward
 *    through the gradients, with the "upstream × local" arithmetic spelled
 *    out at every node. `controls` adds sliders for inputs.
 *  - Quiz (`quiz` prop): the learner types values and/or gradients into the
 *    nodes; checked like any other exercise.
 */

type Quiz = {
  id: string;
  /** Node ids whose forward value the learner must fill in. */
  values?: string[];
  /** Node ids whose gradient ∂out/∂node the learner must fill in. */
  grads?: string[];
  label?: string;
};

type Props = {
  nodes: NodeSpec[];
  output?: string;
  /** Input ids that get a slider (range ±10 unless given). */
  controls?: Array<string | { id: string; min: number; max: number; step?: number }>;
  /** Hide the backward pass (forward-only graphs). */
  forwardOnly?: boolean;
  /** Start with everything revealed instead of stepping. */
  revealed?: boolean;
  quiz?: Quiz;
  children?: React.ReactNode;
};

const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
/** SVG text can't render TeX; turn "w_1" into "w₁". */
function plain(label: string): string {
  return label
    .replace(/_\{?([0-9]+)\}?/g, (_, d: string) => [...d].map((c) => SUB[c] ?? c).join(""))
    .replace(/\^2/g, "²")
    .replace(/\^3/g, "³");
}
const paren = (v: number) => (v < 0 ? `(${fmt(v)})` : fmt(v));

type Stage = { kind: "forward" | "backward"; id: string };

function stagesFor(run: GraphRun, nodes: NodeSpec[], forwardOnly: boolean): Stage[] {
  const fwd: Stage[] = nodes.filter((n) => !isInput(n)).map((n) => ({ kind: "forward", id: n.id }));
  if (forwardOnly) return fwd;
  const bwd: Stage[] = [...nodes]
    .reverse()
    .filter((n) => !(isInput(n) && n.constant))
    .map((n) => ({ kind: "backward", id: n.id }));
  return [...fwd, ...bwd];
}

function forwardTex(n: OpNodeSpec, run: GraphRun): string {
  const name = nodeLabel(n);
  const args = n.inputs.map((p) => nodeLabel(run.byId.get(p)!));
  const vals = n.inputs.map((p) => paren(run.value.get(p)!));
  const v = fmt(run.value.get(n.id)!);
  const [a, b] = args;
  const [va, vb] = vals;
  switch (n.op) {
    case "add":
      return `${name} = ${args.join(" + ")} = ${vals.join(" + ")} = ${v}`;
    case "sub":
      return `${name} = ${a} - ${b} = ${va} - ${vb} = ${v}`;
    case "mul":
      return `${name} = ${args.join(" \\cdot ")} = ${vals.join(" \\cdot ")} = ${v}`;
    case "square":
      return `${name} = ${a}^2 = ${va}^2 = ${v}`;
    case "relu":
      return `${name} = \\mathrm{ReLU}(${a}) = \\max(0, ${va}) = ${v}`;
    case "sigmoid":
      return `${name} = \\sigma(${a}) = \\frac{1}{1+e^{-${va}}} \\approx ${v}`;
    case "tanh":
      return `${name} = \\tanh(${a}) = \\tanh(${va}) \\approx ${v}`;
    case "exp":
      return `${name} = e^{${a}} = e^{${va}} \\approx ${v}`;
    case "neg":
      return `${name} = -${a} = ${v}`;
  }
}

function backwardTex(id: string, run: GraphRun): string {
  const out = nodeLabel(run.byId.get(run.output)!);
  const name = nodeLabel(run.byId.get(id)!);
  const d = (top: string, bottom: string) => `\\frac{\\partial ${top}}{\\partial ${bottom}}`;
  if (id === run.output) return `${d(out, out)} = 1 \\quad\\text{(start of the backward pass)}`;
  const edges = run.edges.filter((e) => e.from === id);
  const symbolic = edges
    .map((e) => `${d(out, nodeLabel(run.byId.get(e.to)!))} \\cdot ${d(nodeLabel(run.byId.get(e.to)!), name)}`)
    .join(" + ");
  const numeric = edges.map((e) => `${paren(e.upstream)} \\cdot ${paren(e.local)}`).join(" + ");
  return `${d(out, name)} = ${symbolic} = ${numeric} = ${fmt(run.grad.get(id)!)}`;
}

const COL_W = 150;
const ROW_H = 92;
const PAD_X = 60;
const PAD_Y = 56;
const PAD_Y_QUIZ = 84;
const ROW_H_QUIZ = 118;

export function CompGraph({ nodes, output, controls = [], forwardOnly = false, revealed = false, quiz, children }: Props) {
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const run = useMemo(() => runGraph(nodes, overrides, output), [nodes, overrides, output]);
  const stages = useMemo(() => stagesFor(run, nodes, forwardOnly), [run, nodes, forwardOnly]);
  const [stage, setStage] = useState(revealed || quiz ? stages.length - 1 : -1);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (stage >= stages.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setStage((s) => s + 1), 1100);
    return () => clearTimeout(t);
  }, [playing, stage, stages.length]);

  // Layout: one column per depth, nodes stacked in declaration order.
  const padTop = quiz?.grads?.length ? PAD_Y_QUIZ : PAD_Y;
  const rowH = quiz?.grads?.length ? ROW_H_QUIZ : ROW_H;
  const layout = useMemo(() => {
    const minDepth = Math.min(...[...run.depth.values()]);
    const cols = new Map<number, string[]>();
    for (const n of nodes) {
      const c = run.depth.get(n.id)! - minDepth;
      if (!cols.has(c)) cols.set(c, []);
      cols.get(c)!.push(n.id);
    }
    const maxRows = Math.max(...[...cols.values()].map((c) => c.length));
    const pos = new Map<string, { x: number; y: number }>();
    for (const [c, ids] of cols) {
      const offset = ((maxRows - ids.length) * rowH) / 2;
      ids.forEach((id, r) => pos.set(id, { x: PAD_X + c * COL_W, y: padTop + offset + r * rowH }));
    }
    const width = PAD_X * 2 + (Math.max(...cols.keys()) * COL_W);
    const height = padTop + PAD_Y + (maxRows - 1) * rowH;
    return { pos, width, height };
  }, [nodes, run.depth, padTop, rowH]);

  // Quizzes show everything at once, with no step highlighted.
  const current = !quiz && stage >= 0 ? stages[stage] : null;
  const fwdCount = stages.filter((s) => s.kind === "forward").length;
  const valueShown = (id: string) => {
    if (isInput(run.byId.get(id)!)) return true;
    const i = stages.findIndex((s) => s.kind === "forward" && s.id === id);
    return i !== -1 && i <= stage;
  };
  const gradShown = (id: string) => {
    const i = stages.findIndex((s) => s.kind === "backward" && s.id === id);
    return i !== -1 && i <= stage;
  };

  // Quiz state
  const core = useExerciseCore(quiz?.id ?? null);
  const quizCore = quiz ? core : null;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const quizFields = useMemo(
    () => [
      ...(quiz?.values ?? []).map((id) => ({ key: `v:${id}`, id, kind: "value" as const })),
      ...(quiz?.grads ?? []).map((id) => ({ key: `g:${id}`, id, kind: "grad" as const })),
    ],
    [quiz],
  );
  const expected = (f: (typeof quizFields)[number]) =>
    f.kind === "value" ? run.value.get(f.id)! : run.grad.get(f.id)!;
  const showQuizAnswers = quizCore ? quizCore.revealed || (quizCore.initiallySolved && quizCore.attempts === 0) : false;

  function checkQuiz() {
    if (!quizCore) return;
    const m: Record<string, boolean> = {};
    const wrong: string[] = [];
    for (const f of quizFields) {
      const ok = matchesNumber(answers[f.key] ?? "", expected(f));
      m[f.key] = ok;
      if (!ok) wrong.push(f.key);
    }
    setMarks(m);
    quizCore.submit(wrong.length === 0, { answers, wrong });
  }

  const quizField = (id: string, kind: "value" | "grad") => quizFields.find((f) => f.id === id && f.kind === kind);

  const outLabel = plain(nodeLabel(run.byId.get(run.output)!));

  const svg = (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="w-full max-w-full select-none"
      style={{ maxHeight: 460 }}
      role="img"
      aria-label="Computational graph"
    >
      <defs>
        <marker id="cg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="fill-neutral-400 dark:fill-neutral-500" />
        </marker>
      </defs>

      {run.edges.map((e) => {
        const a = layout.pos.get(e.from)!;
        const b = layout.pos.get(e.to)!;
        const active =
          current?.kind === "backward" && current.id === e.from && gradShown(e.to);
        const hot = current && current.kind === "forward" && current.id === e.to;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        return (
          <g key={`${e.from}-${e.to}`}>
            <line
              x1={a.x + 30}
              y1={a.y}
              x2={b.x - 30}
              y2={b.y}
              markerEnd="url(#cg-arrow)"
              strokeWidth={active || hot ? 3 : 1.5}
              className={
                active
                  ? "stroke-orange-500"
                  : hot
                    ? "stroke-indigo-500"
                    : "stroke-neutral-300 dark:stroke-neutral-600"
              }
            />
            {active && (
              <text x={mx} y={my - 8} textAnchor="middle" className="fill-orange-600 text-[11px] font-medium dark:fill-orange-400">
                local {fmt(e.local)}
              </text>
            )}
          </g>
        );
      })}

      {nodes.map((n) => {
        const p = layout.pos.get(n.id)!;
        const input = isInput(n);
        const isCur = current?.id === n.id;
        const label = plain(nodeLabel(n));
        const vField = quizField(n.id, "value");
        const gField = quizField(n.id, "grad");
        return (
          <g key={n.id}>
            {input ? (
              <rect
                x={p.x - 30}
                y={p.y - 18}
                width={60}
                height={36}
                rx={8}
                strokeWidth={isCur ? 3 : 1.5}
                className={`${n.constant ? "fill-neutral-100 dark:fill-neutral-800" : "fill-sky-50 dark:fill-sky-950"} ${
                  isCur ? "stroke-orange-500" : "stroke-sky-400 dark:stroke-sky-700"
                }`}
              />
            ) : (
              <circle
                cx={p.x}
                cy={p.y}
                r={26}
                strokeWidth={isCur ? 3 : 1.5}
                className={`fill-white dark:fill-neutral-900 ${
                  isCur
                    ? current?.kind === "backward"
                      ? "stroke-orange-500"
                      : "stroke-indigo-500"
                    : "stroke-neutral-400 dark:stroke-neutral-600"
                }`}
              />
            )}
            <text
              x={p.x}
              y={p.y + 5}
              textAnchor="middle"
              className="fill-neutral-800 text-[14px] font-semibold dark:fill-neutral-100"
            >
              {input ? label : OP_SYMBOL[(n as OpNodeSpec).op]}
            </text>

            {/* value under the node */}
            {vField && quizCore ? (
              <QuizInput
                x={p.x}
                y={p.y + 30}
                prefix={`${label} =`}
                value={showQuizAnswers ? fmt(expected(vField)) : (answers[vField.key] ?? "")}
                mark={showQuizAnswers ? true : marks[vField.key]}
                disabled={quizCore.solved}
                onChange={(v) => {
                  setAnswers((s) => ({ ...s, [vField.key]: v }));
                  setMarks((m) => ({ ...m, [vField.key]: undefined as unknown as boolean }));
                }}
                onEnter={checkQuiz}
              />
            ) : (
              valueShown(n.id) && (
                <text
                  x={p.x}
                  y={p.y + (input ? 36 : 44)}
                  textAnchor="middle"
                  className="fill-indigo-700 text-[12px] font-medium dark:fill-indigo-300"
                >
                  {input ? fmt(run.value.get(n.id)!) : `${label} = ${fmt(run.value.get(n.id)!)}`}
                </text>
              )
            )}

            {/* gradient above the node */}
            {gField && quizCore ? (
              <QuizInput
                x={p.x}
                y={p.y - 58}
                prefix={`∂${outLabel}/∂${label} =`}
                value={showQuizAnswers ? fmt(expected(gField)) : (answers[gField.key] ?? "")}
                mark={showQuizAnswers ? true : marks[gField.key]}
                disabled={quizCore.solved}
                tone="grad"
                onChange={(v) => {
                  setAnswers((s) => ({ ...s, [gField.key]: v }));
                  setMarks((m) => ({ ...m, [gField.key]: undefined as unknown as boolean }));
                }}
                onEnter={checkQuiz}
              />
            ) : (
              !quiz &&
              gradShown(n.id) && (
                <text
                  x={p.x}
                  y={p.y - (input ? 26 : 34)}
                  textAnchor="middle"
                  className="fill-orange-600 text-[12px] font-semibold dark:fill-orange-400"
                >
                  ∂{outLabel}/∂{label} = {fmt(run.grad.get(n.id)!)}
                </text>
              )
            )}
          </g>
        );
      })}
    </svg>
  );

  const controlsUI = controls.length > 0 && (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {controls.map((c) => {
        const spec = typeof c === "string" ? { id: c, min: -10, max: 10, step: 0.5 } : { step: 0.5, ...c };
        const n = run.byId.get(spec.id);
        if (!n) return null;
        const v = run.value.get(spec.id)!;
        return (
          <label key={spec.id} className="flex items-center gap-3 text-sm">
            <span className="w-14 text-right font-mono">{plain(nodeLabel(n))} = {fmt(v)}</span>
            <input
              type="range"
              min={spec.min}
              max={spec.max}
              step={spec.step}
              value={v}
              onChange={(e) => setOverrides((o) => ({ ...o, [spec.id]: Number(e.target.value) }))}
              className="flex-1 accent-indigo-600"
            />
          </label>
        );
      })}
    </div>
  );

  if (quiz && quizCore) {
    return (
      <ExerciseUIProvider value={quizCore.ui}>
        <div
          className={`not-prose my-6 rounded-xl border p-4 ${
            quizCore.solved
              ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
              : "border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20"
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
              {quiz.label ?? "Fill in the graph"}
            </span>
            {quizCore.solved && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {quizCore.revealed ? "Solution shown" : "✓ Correct"}
              </span>
            )}
          </div>
          <div className="overflow-x-auto">{svg}</div>
          <div className="lesson-prose">{children}</div>
          {!quizCore.solved && (
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={checkQuiz}
                className="rounded-md bg-neutral-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900"
              >
                Check
              </button>
              {quizCore.attempts > 0 && (
                <span className="text-xs text-rose-600 dark:text-rose-400">Fix the boxes marked in red.</span>
              )}
              {quizCore.canReveal && (
                <button type="button" onClick={quizCore.reveal} className="text-xs text-neutral-500 underline">
                  Show the solution
                </button>
              )}
            </div>
          )}
        </div>
      </ExerciseUIProvider>
    );
  }

  return (
    <figure className="not-prose my-6 rounded-xl border border-neutral-200 bg-neutral-50/60 p-4 dark:border-neutral-800 dark:bg-neutral-900/40">
      <div className="overflow-x-auto">{svg}</div>
      {controlsUI}
      <div className="mt-3 min-h-12 rounded-md bg-white px-3 py-2 text-sm dark:bg-neutral-950">
        {current ? (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span
              className={`text-xs font-semibold uppercase tracking-wide ${
                current.kind === "forward" ? "text-indigo-600 dark:text-indigo-400" : "text-orange-600 dark:text-orange-400"
              }`}
            >
              {current.kind === "forward" ? "Forward" : "Backward"}
            </span>
            <span className="overflow-x-auto">
              <Tex>
                {current.kind === "forward"
                  ? forwardTex(run.byId.get(current.id) as OpNodeSpec, run)
                  : backwardTex(current.id, run)}
              </Tex>
            </span>
          </div>
        ) : (
          <span className="text-neutral-500">
            Press <b>Next</b> to run the forward pass{forwardOnly ? "" : ", then the backward pass"}.
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={() => { setPlaying(false); setStage((s) => Math.max(-1, s - 1)); }} disabled={stage < 0} className="rounded-md border border-neutral-300 px-3 py-1 disabled:opacity-40 dark:border-neutral-700">← Back</button>
        <button type="button" onClick={() => { setPlaying(false); setStage((s) => Math.min(stages.length - 1, s + 1)); }} disabled={stage >= stages.length - 1} className="rounded-md bg-indigo-600 px-3 py-1 font-medium text-white disabled:opacity-40">Next →</button>
        <button type="button" onClick={() => { if (stage >= stages.length - 1) setStage(-1); setPlaying((p) => !p); }} className="rounded-md border border-neutral-300 px-3 py-1 dark:border-neutral-700">{playing ? "Pause" : "Play"}</button>
        <button type="button" onClick={() => { setPlaying(false); setStage(-1); }} className="rounded-md px-3 py-1 text-neutral-500 hover:underline">Reset</button>
        <span className="ml-auto text-xs text-neutral-500">
          {stage < fwdCount ? `forward ${Math.max(0, stage + 1)}/${fwdCount}` : `backward ${stage + 1 - fwdCount}/${stages.length - fwdCount}`}
        </span>
      </div>
      {children && <figcaption className="lesson-prose mt-2 text-sm text-neutral-600 dark:text-neutral-400">{children}</figcaption>}
    </figure>
  );
}

function QuizInput(props: {
  x: number;
  y: number;
  prefix: string;
  value: string;
  mark: boolean | undefined;
  disabled: boolean;
  tone?: "value" | "grad";
  onChange: (v: string) => void;
  onEnter: () => void;
}) {
  const w = 148;
  const h = 28;
  return (
    <foreignObject x={props.x - w / 2} y={props.y} width={w} height={h}>
      <div className="flex h-full items-center justify-center gap-1 text-[11px]">
        <span className={props.tone === "grad" ? "whitespace-nowrap text-orange-600 dark:text-orange-400" : "whitespace-nowrap text-indigo-700 dark:text-indigo-300"}>
          {props.prefix}
        </span>
        <input
          value={props.value}
          disabled={props.disabled}
          onChange={(e) => props.onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && props.onEnter()}
          inputMode="decimal"
          placeholder="?"
          className={`w-14 shrink-0 rounded border bg-white px-1 py-0.5 font-mono text-[11px] outline-none dark:bg-neutral-900 ${
            props.mark === true
              ? "border-emerald-500"
              : props.mark === false
                ? "border-rose-500"
                : "border-neutral-300 dark:border-neutral-600"
          }`}
        />
      </div>
    </foreignObject>
  );
}

