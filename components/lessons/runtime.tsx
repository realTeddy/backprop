"use client";

/**
 * Lesson runtime: the components lesson MDX is written with.
 *
 *   <Lesson>            wraps the steps; reveals them one at a time
 *     <Step title>      a chunk of teaching; "Continue" unlocks once its
 *                       exercises are solved
 *       <Exercise id>   numeric answers: <Blank name label answer />
 *       <Choice id>     multiple choice: <Option correct>…</Option>
 *       <Hint>          shown after the first wrong answer
 *       <Solution>      shown on reveal, or (collapsed) after solving
 *
 * Every answer, hint, reveal and step is logged to lesson_events so lessons
 * can be adapted to the learner later.
 */

import Link from "next/link";
import {
  Children,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { completeLesson, logLessonEvent, startLesson, type CompleteLessonResult } from "@/lib/lessons/actions";
import { matchesNumber } from "@/lib/lessons/expr";
import { fmt } from "@/lib/lessons/graph";
import { Tex } from "@/components/lessons/tex";

// ---------------------------------------------------------------------------
// Lesson-level context (provided by LessonShell on the lesson page)

type LessonCtx = {
  lessonId: string;
  initialSolved: Set<string>;
  resumeStep: number;
  nextHref: string | null;
  nextTitle: string | null;
  topicHref: string;
  completedBefore: boolean;
  /** Current step index, for logging and the help panel. */
  currentStep: number;
  setCurrentStep: (n: number) => void;
};

const LessonContext = createContext<LessonCtx | null>(null);

export function useLesson(): LessonCtx {
  const ctx = useContext(LessonContext);
  if (!ctx) throw new Error("Lesson components must be inside <LessonShell>");
  return ctx;
}

export function LessonShell(props: {
  lessonId: string;
  initialSolved: string[];
  resumeStep: number;
  nextHref: string | null;
  nextTitle: string | null;
  topicHref: string;
  completedBefore: boolean;
  children: ReactNode;
}) {
  const [currentStep, setCurrentStep] = useState(props.resumeStep);
  const initialSolved = useMemo(() => new Set(props.initialSolved), [props.initialSolved]);
  const value = useMemo<LessonCtx>(
    () => ({
      lessonId: props.lessonId,
      initialSolved,
      resumeStep: props.resumeStep,
      nextHref: props.nextHref,
      nextTitle: props.nextTitle,
      topicHref: props.topicHref,
      completedBefore: props.completedBefore,
      currentStep,
      setCurrentStep,
    }),
    [props.lessonId, initialSolved, props.resumeStep, props.nextHref, props.nextTitle, props.topicHref, props.completedBefore, currentStep],
  );

  useEffect(() => {
    startLesson(props.lessonId).catch(() => {});
  }, [props.lessonId]);

  return <LessonContext.Provider value={value}>{props.children}</LessonContext.Provider>;
}

function log(input: Parameters<typeof logLessonEvent>[0]) {
  logLessonEvent(input).catch((err) => console.warn("[lesson] log failed", err));
}

// ---------------------------------------------------------------------------
// <Lesson> and <Step>

type StepPos = {
  index: number;
  total: number;
  isCurrent: boolean;
  advance: () => void;
};
const StepPosContext = createContext<StepPos | null>(null);

export function Lesson({ children }: { children: ReactNode }) {
  const lesson = useLesson();
  const steps = Children.toArray(children).filter(
    (c) => typeof c === "object" && c !== null,
  );
  const total = steps.length;
  const [revealed, setRevealed] = useState(() => Math.min(lesson.resumeStep, total - 1));
  const [finishing, setFinishing] = useState(false);
  const [result, setResult] = useState<CompleteLessonResult | null>(null);
  const { setCurrentStep, lessonId } = lesson;

  const advance = useCallback(() => {
    if (revealed < total - 1) {
      const next = revealed + 1;
      setRevealed(next);
      setCurrentStep(next);
      log({ lessonId, step: next, exerciseId: null, kind: "step", correct: null });
      requestAnimationFrame(() => {
        document.getElementById(`step-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return;
    }
    setFinishing(true);
    completeLesson(lessonId)
      .then((r) => setResult(r))
      .catch((err) => console.warn("[lesson] complete failed", err))
      .finally(() => setFinishing(false));
  }, [revealed, total, lessonId, setCurrentStep]);

  const pct = result ? 100 : Math.round((revealed / total) * 100);

  return (
    <div className="space-y-10">
      <div className="sticky top-0 z-10 -mx-2 bg-white/90 px-2 py-2 backdrop-blur dark:bg-neutral-950/90">
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span>
            Step {Math.min(revealed + 1, total)} of {total}
          </span>
          <span>{pct}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {steps.slice(0, revealed + 1).map((step, i) => (
        <StepPosContext.Provider
          key={i}
          value={{ index: i, total, isCurrent: i === revealed && !result, advance }}
        >
          <div id={`step-${i}`} className="scroll-mt-16 animate-[fadein_0.4s_ease-out]">
            {step}
          </div>
        </StepPosContext.Provider>
      ))}

      {finishing && <p className="text-sm text-neutral-500">Saving your progress…</p>}
      {result && <LessonComplete result={result} />}
    </div>
  );
}

function LessonComplete({ result }: { result: CompleteLessonResult }) {
  const { nextHref, nextTitle, topicHref } = useLesson();
  return (
    <section className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-800 dark:bg-emerald-950/50">
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
        Lesson complete
      </p>
      <p className="mt-2 text-2xl font-semibold">Score {result.score}/100</p>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
        {result.topicComplete
          ? `Topic finished — mastery ${result.topicScore}/100. The next topics on your map are unlocked.`
          : `Topic mastery is now ${result.topicScore}/100.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {nextHref ? (
          <Link
            href={nextHref as never}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Next: {nextTitle} →
          </Link>
        ) : (
          <Link
            href="/dashboard"
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Back to your map →
          </Link>
        )}
        <Link href={topicHref as never} className="rounded-md px-4 py-2 text-sm underline">
          All lessons in this topic
        </Link>
      </div>
    </section>
  );
}

type StepCtx = {
  register: (id: string) => void;
  solve: (id: string) => void;
  index: number;
};
const StepContext = createContext<StepCtx | null>(null);

export function Step({ title, children }: { title?: string; children: ReactNode }) {
  const pos = useContext(StepPosContext);
  if (!pos) throw new Error("<Step> must be inside <Lesson>");
  const [required, setRequired] = useState<Set<string>>(() => new Set());
  const [solved, setSolved] = useState<Set<string>>(() => new Set());

  const register = useCallback((id: string) => {
    setRequired((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const solve = useCallback((id: string) => {
    setSolved((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  const ctx = useMemo(() => ({ register, solve, index: pos.index }), [register, solve, pos.index]);

  const remaining = [...required].filter((id) => !solved.has(id)).length;
  const isLast = pos.index === pos.total - 1;

  return (
    <StepContext.Provider value={ctx}>
      <section className="lesson-prose">
        {title && <h2 className="!mt-0 text-xl font-semibold">{title}</h2>}
        {children}
        {pos.isCurrent && (
          <div className="not-prose mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={pos.advance}
              disabled={remaining > 0}
              className="rounded-md bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500 dark:disabled:bg-neutral-800"
            >
              {isLast ? "Finish lesson" : "Continue"}
            </button>
            {remaining > 0 && (
              <span className="text-xs text-neutral-500">
                Solve the {remaining === 1 ? "exercise" : `${remaining} exercises`} above to continue
              </span>
            )}
          </div>
        )}
      </section>
    </StepContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Shared exercise state

type ExerciseUI = {
  attempts: number;
  solved: boolean;
  revealed: boolean;
  hintVisible: boolean;
  canReveal: boolean;
  reveal: () => void;
};
const ExerciseUIContext = createContext<ExerciseUI | null>(null);

/** Lets custom exercises (e.g. graph quizzes) show <Hint>/<Solution> children. */
export function ExerciseUIProvider({ value, children }: { value: ExerciseUI; children: ReactNode }) {
  return <ExerciseUIContext.Provider value={value}>{children}</ExerciseUIContext.Provider>;
}

/** Registration, logging and hint/solution state shared by every exercise type. */
export function useExerciseCore(id: string | null) {
  const lesson = useLesson();
  const step = useContext(StepContext);
  const initiallySolved = id !== null && lesson.initialSolved.has(id);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(initiallySolved);
  const [revealed, setRevealed] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const mountedAt = useRef(0);
  const { lessonId } = lesson;
  const stepIndex = step?.index ?? null;

  useEffect(() => {
    mountedAt.current = Date.now();
    if (id === null) return;
    step?.register(id);
    if (initiallySolved) step?.solve(id);
  }, [id, step, initiallySolved]);

  const submit = useCallback(
    (correct: boolean, payload: Record<string, unknown>) => {
      if (id === null) return;
      const n = attempts + 1;
      setAttempts(n);
      log({
        lessonId,
        step: stepIndex,
        exerciseId: id,
        kind: "answer",
        correct,
        payload: { ...payload, attempt: n, ms: Date.now() - mountedAt.current },
      });
      if (correct) {
        setSolved(true);
        step?.solve(id);
      } else if (!hintVisible) {
        setHintVisible(true);
        log({ lessonId, step: stepIndex, exerciseId: id, kind: "hint", correct: null });
      }
    },
    [attempts, hintVisible, id, lessonId, step, stepIndex],
  );

  const reveal = useCallback(() => {
    if (id === null) return;
    setRevealed(true);
    setSolved(true);
    step?.solve(id);
    log({ lessonId, step: stepIndex, exerciseId: id, kind: "reveal", correct: null });
  }, [id, lessonId, step, stepIndex]);

  const ui: ExerciseUI = {
    attempts,
    solved,
    revealed,
    hintVisible: hintVisible && !solved,
    canReveal: attempts >= 2 && !solved,
    reveal,
  };
  return { ...ui, submit, ui, initiallySolved };
}

export function Hint({ children }: { children: ReactNode }) {
  const ui = useContext(ExerciseUIContext);
  if (!ui?.hintVisible) return null;
  return (
    <div className="not-prose my-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
      <span className="mr-1 font-semibold">Hint:</span>
      <div className="lesson-prose-inline inline">{children}</div>
    </div>
  );
}

export function Solution({ children }: { children: ReactNode }) {
  const ui = useContext(ExerciseUIContext);
  if (!ui) return null;
  if (ui.revealed) {
    return (
      <div className="my-3 rounded-md border border-sky-300 bg-sky-50 px-4 py-3 text-sm dark:border-sky-800 dark:bg-sky-950/40">
        <p className="!my-0 font-semibold text-sky-800 dark:text-sky-300">Worked solution</p>
        {children}
      </div>
    );
  }
  if (!ui.solved) return null;
  return (
    <details className="my-3 rounded-md border border-neutral-200 px-4 py-2 text-sm dark:border-neutral-800">
      <summary className="cursor-pointer text-neutral-600 dark:text-neutral-400">See the worked solution</summary>
      {children}
    </details>
  );
}

function ExerciseFrame({
  label,
  core,
  children,
  footer,
}: {
  label: string;
  core: ReturnType<typeof useExerciseCore>;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <ExerciseUIContext.Provider value={core.ui}>
      <div
        className={`my-6 rounded-xl border p-5 transition-colors ${
          core.solved
            ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
            : "border-indigo-200 bg-indigo-50/40 dark:border-indigo-900 dark:bg-indigo-950/20"
        }`}
      >
        <div className="not-prose mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
            {label}
          </span>
          {core.solved && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {core.revealed ? "Solution shown" : core.initiallySolved && core.attempts === 0 ? "✓ Solved earlier" : "✓ Correct"}
            </span>
          )}
        </div>
        {children}
        {footer}
        {core.canReveal && (
          <button
            type="button"
            onClick={core.reveal}
            className="not-prose mt-3 text-xs text-neutral-500 underline hover:text-neutral-800 dark:hover:text-neutral-200"
          >
            Show the solution
          </button>
        )}
      </div>
    </ExerciseUIContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// <Exercise> with <Blank>s

type BlankSpec = { name: string; answer: number; tolerance?: number };
type BlankState = { value: string; status: "idle" | "right" | "wrong" };
type ExerciseCtx = {
  register: (b: BlankSpec) => void;
  state: Record<string, BlankState>;
  setValue: (name: string, value: string) => void;
  locked: boolean;
  submit: () => void;
};
const ExerciseContext = createContext<ExerciseCtx | null>(null);

export function Exercise({
  id,
  label = "Your turn",
  children,
}: {
  id: string;
  label?: string;
  children: ReactNode;
}) {
  const core = useExerciseCore(id);
  const specs = useRef(new Map<string, BlankSpec>());
  const [state, setState] = useState<Record<string, BlankState>>({});

  const register = useCallback((b: BlankSpec) => {
    specs.current.set(b.name, b);
    setState((prev) =>
      prev[b.name] ? prev : { ...prev, [b.name]: { value: "", status: "idle" } },
    );
  }, []);

  // Fill in answers when solved earlier or revealed.
  const showAnswers = core.revealed || (core.initiallySolved && core.attempts === 0);
  useEffect(() => {
    if (!showAnswers) return;
    setState((prev) => {
      const next = { ...prev };
      for (const [name, spec] of specs.current) {
        next[name] = { value: fmt(spec.answer), status: "right" };
      }
      return next;
    });
  }, [showAnswers]);

  const setValue = useCallback((name: string, value: string) => {
    setState((prev) => ({ ...prev, [name]: { value, status: "idle" } }));
  }, []);

  const submit = useCallback(() => {
    const next: Record<string, BlankState> = {};
    const answers: Record<string, string> = {};
    const wrong: string[] = [];
    for (const [name, spec] of specs.current) {
      const value = state[name]?.value ?? "";
      answers[name] = value;
      const ok = matchesNumber(value, spec.answer, spec.tolerance);
      if (!ok) wrong.push(name);
      next[name] = { value, status: ok ? "right" : "wrong" };
    }
    setState(next);
    core.submit(wrong.length === 0, { answers, wrong });
  }, [core, state]);

  const filled = Object.values(state).some((s) => s.value.trim() !== "");
  const ctx = useMemo(
    () => ({ register, state, setValue, locked: core.solved, submit }),
    [register, state, setValue, core.solved, submit],
  );

  return (
    <ExerciseContext.Provider value={ctx}>
      <ExerciseFrame
        label={label}
        core={core}
        footer={
          !core.solved && (
            <div className="not-prose mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={submit}
                disabled={!filled}
                className="rounded-md bg-neutral-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                Check
              </button>
              {core.attempts > 0 && (
                <span className="text-xs text-rose-600 dark:text-rose-400">
                  Not quite. Fix the fields marked in red.
                </span>
              )}
            </div>
          )
        }
      >
        {children}
      </ExerciseFrame>
    </ExerciseContext.Provider>
  );
}

/** One numeric answer. `label` is TeX. Accepts arithmetic like "-8*4". */
export function Blank({
  name,
  label,
  answer,
  tolerance,
  unit,
}: {
  name: string;
  label?: string;
  answer: number;
  tolerance?: number;
  unit?: string;
}) {
  const ex = useContext(ExerciseContext);
  if (!ex) throw new Error("<Blank> must be inside <Exercise>");
  const { register } = ex;
  useEffect(() => {
    register({ name, answer, tolerance });
  }, [register, name, answer, tolerance]);
  const s = ex.state[name] ?? { value: "", status: "idle" };
  const inputId = useId();

  return (
    <div className="not-prose my-2 flex items-center gap-3">
      <label htmlFor={inputId} className="min-w-20 text-right text-sm">
        <Tex>{(label ?? name) + " ="}</Tex>
      </label>
      <input
        id={inputId}
        value={s.value}
        disabled={ex.locked}
        onChange={(e) => ex.setValue(name, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") ex.submit();
        }}
        inputMode="decimal"
        autoComplete="off"
        placeholder="?"
        className={`w-32 rounded-md border bg-white px-3 py-1.5 font-mono text-sm outline-none transition focus:ring-2 focus:ring-indigo-400 dark:bg-neutral-900 ${
          s.status === "right"
            ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
            : s.status === "wrong"
              ? "border-rose-500 text-rose-700 dark:text-rose-300"
              : "border-neutral-300 dark:border-neutral-700"
        }`}
      />
      {unit && <span className="text-sm text-neutral-500">{unit}</span>}
      {s.status === "right" && <span className="text-emerald-600">✓</span>}
      {s.status === "wrong" && <span className="text-rose-600">✗</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// <Choice> with <Option>s

type ChoiceCtx = {
  picked: Set<string>;
  pick: (key: string, correct: boolean, text: string) => void;
  locked: boolean;
  showCorrect: boolean;
};
const ChoiceContext = createContext<ChoiceCtx | null>(null);

export function Choice({
  id,
  label = "Quick check",
  children,
}: {
  id: string;
  label?: string;
  children: ReactNode;
}) {
  const core = useExerciseCore(id);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());

  const pick = useCallback(
    (key: string, correct: boolean, text: string) => {
      setPicked((prev) => new Set(prev).add(key));
      core.submit(correct, { option: text.slice(0, 200) });
    },
    [core],
  );

  const ctx = useMemo(
    () => ({
      picked,
      pick,
      locked: core.solved,
      showCorrect: core.revealed || (core.initiallySolved && core.attempts === 0),
    }),
    [picked, pick, core.solved, core.revealed, core.initiallySolved, core.attempts],
  );

  return (
    <ChoiceContext.Provider value={ctx}>
      <ExerciseFrame label={label} core={core}>
        {children}
      </ExerciseFrame>
    </ChoiceContext.Provider>
  );
}

export function Option({ correct = false, children }: { correct?: boolean; children: ReactNode }) {
  const ctx = useContext(ChoiceContext);
  const key = useId();
  const ref = useRef<HTMLButtonElement>(null);
  if (!ctx) throw new Error("<Option> must be inside <Choice>");
  const wasPicked = ctx.picked.has(key);
  const showRight = (wasPicked && correct) || (ctx.showCorrect && correct);
  const showWrong = wasPicked && !correct;

  return (
    <button
      ref={ref}
      type="button"
      disabled={ctx.locked || wasPicked}
      onClick={() => ctx.pick(key, correct, ref.current?.innerText ?? "")}
      className={`not-prose my-2 flex w-full items-start gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition ${
        showRight
          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
          : showWrong
            ? "border-rose-400 bg-rose-50 opacity-70 dark:bg-rose-950/30"
            : "border-neutral-300 bg-white hover:border-indigo-400 hover:bg-indigo-50 disabled:hover:border-neutral-300 disabled:hover:bg-white dark:border-neutral-700 dark:bg-neutral-900 dark:hover:bg-indigo-950/30 dark:disabled:hover:bg-neutral-900"
      }`}
    >
      <span className="mt-0.5 w-4 shrink-0 text-center">{showRight ? "✓" : showWrong ? "✗" : "○"}</span>
      <span className="lesson-option">{children}</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Prose helpers

export function Callout({
  type = "note",
  title,
  children,
}: {
  type?: "note" | "insight" | "warning" | "recap";
  title?: string;
  children: ReactNode;
}) {
  const styles = {
    note: "border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900",
    insight: "border-violet-300 bg-violet-50 dark:border-violet-800 dark:bg-violet-950/40",
    warning: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40",
    recap: "border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40",
  }[type];
  const defaultTitle = { note: "Note", insight: "Key idea", warning: "Watch out", recap: "Where you left off" }[type];
  return (
    <aside className={`my-6 rounded-xl border-l-4 px-5 py-4 ${styles}`}>
      <p className="!mt-0 !mb-1 text-xs font-semibold uppercase tracking-wide opacity-70">{title ?? defaultTitle}</p>
      <div className="callout-body">{children}</div>
    </aside>
  );
}
