# Authored lessons

Topics with authored lessons are taught by interactive MDX lessons instead of
the AI chat tutor. Lessons are graded in the browser (no model calls), every
interaction is logged, and lessons are revised based on that log.

## Layout

| Path | What |
|---|---|
| `content/lessons/<topic>/<nn>-<slug>.mdx` | Lesson body |
| `lib/lessons/registry.ts` | Lesson metadata, in teaching order (title, summary, minutes) |
| `lib/lessons/content.ts` | Lesson id → MDX import and source path (keep in sync with the registry) |
| `components/lessons/runtime.tsx` | `Lesson`, `Step`, `Exercise`, `Blank`, `Choice`, `Option`, `Hint`, `Solution`, `Callout` |
| `components/lessons/comp-graph.tsx` | `CompGraph`: step-through forward/backward graph, or a fill-in quiz |
| `components/lessons/plots.tsx` | `ActivationPlot`, `NudgeLab` (Mafs) |
| `components/lessons/path-on-surface.tsx` | `PathOnSurface` (multivariable chain rule) |
| `lib/lessons/actions.ts` | Server actions: log events, start/complete a lesson, roll up topic mastery |
| `lib/lessons/scoring.ts` | Exercise credit → lesson score → topic score |
| `app/api/lesson-help/route.ts` | "Ask about this step" (user's own API key; sees the step's MDX source) |

## Writing a lesson

```mdx
<Lesson>

<Step title="Short title">

Prose with $inline$ and $$display$$ math.

<CompGraph nodes={[{ id: "x", kind: "input", value: 2 }, { id: "y", op: "square", inputs: ["x"] }]} />

<Exercise id="unique-in-lesson">

<Blank name="y" label="y" answer={4} />

<Hint>Shown after the first wrong answer.</Hint>

<Solution>Shown on reveal (after 2 wrong tries), or collapsed after solving.</Solution>

</Exercise>

</Step>

</Lesson>
```

Rules:

- Every top-level child of `<Lesson>` is a `<Step>`. Steps unlock one at a time,
  and "Continue" waits until every exercise in the step is solved.
- Leave blank lines around markdown inside JSX blocks.
- Don't write a bare `<` or `{` in prose: MDX reads them as JSX. Inside `$…$` math they're fine.
- Props must be plain data (the MDX renders on the server), so functions are
  picked by name: `ActivationPlot fn="relu"`, `PathOnSurface surface="bowl" path="circle"`.
- `Blank` labels are TeX strings. Answers accept arithmetic (`2*3+1`, `-8 × 4`, `e^-1`);
  the default tolerance is 0.1% relative.
- Exercise ids are stored in the activity log, so don't rename an id once learners have used it.
- Graph op nodes: `add` (n-ary), `sub`, `mul` (n-ary), `square`, `relu`, `sigmoid`,
  `tanh`, `exp`, `neg`. Nodes must be listed after their inputs. `constant: true`
  marks inputs (like a target `y`) that get no gradient.
- Teaching style for this learner: a worked example in a table, then a near-copy to
  imitate, then a variation. Forward pass first, with every number written down.

Preview without signing in (dev server only):
`http://localhost:3000/dev/lessons/<topic>/<slug>` (add `?all=1` to reveal every step).

## Scoring

Per exercise: first try = 1, solved after retries = 0.75 (0.6 with a hint shown),
solution revealed = 0.3. Lesson score = mean × 100 (best attempt kept). Topic
mastery = mean of lesson scores, with unfinished lessons counting 0. It's capped at 69
(below the unlock threshold) until every lesson is complete, and never drops below
an earlier score.

## Adapting lessons

1. Pull a read-only connection string into a temp file outside the repo
   (`vercel env pull` from a linked scratch directory gives `POSTGRES_URL_NON_POOLING`).
2. `node --env-file=<that file> scripts/lesson-report.mjs [--topic chain-rule] [--since YYYY-MM-DD]`
3. Look for exercises that weren't solved first try, the wrong answers themselves (they show the
   misconception), revealed solutions, long time on a step, and help questions.
4. Revise: add a worked example or a smaller intermediate exercise before the hard one,
   fix confusing wording, or add a short review lesson. Write the next topic's lessons
   to fit what the learner found hard.
5. Delete the temp env file.
