#!/usr/bin/env node
/**
 * Learner activity report for adapting lessons (read-only).
 *
 * Shows, per lesson: progress and score; per exercise: attempts, first-try
 * correctness, the wrong answers given, hints and reveals; time per step;
 * and every question asked in the "Ask about this step" helper.
 *
 * Usage:
 *   node --env-file=<env file> scripts/lesson-report.mjs [--since 2026-11-01] [--topic chain-rule]
 * Needs POSTGRES_URL_NON_POOLING or DATABASE_URL (Postgres role, bypasses RLS).
 */
import postgres from "postgres";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1];
};
const since = opt("since") ?? "1970-01-01";
const topic = opt("topic");
const url = process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL;
if (!url) {
  console.error("Set POSTGRES_URL_NON_POOLING or DATABASE_URL");
  process.exit(2);
}
const sql = postgres(url, { max: 1, prepare: false });

const fmtMs = (ms) => (ms == null ? "?" : ms < 60000 ? `${Math.round(ms / 1000)}s` : `${(ms / 60000).toFixed(1)}m`);

try {
  const mastery = await sql`
    select topic_id, score, last_practiced_at, notes from topic_mastery order by topic_id`;
  console.log("# Mastery\n");
  for (const m of mastery) {
    console.log(`- ${m.topic_id}: ${m.score}  (last ${m.last_practiced_at?.toISOString().slice(0, 10) ?? "never"})`);
  }

  const progress = await sql`
    select lesson_id, topic_id, current_step, score, started_at, completed_at, updated_at
    from lesson_progress
    where (${topic}::text is null or topic_id = ${topic})
    order by started_at`;
  const events = await sql`
    select lesson_id, step, exercise_id, kind, correct, payload, created_at
    from lesson_events
    where created_at >= ${since}::timestamptz
      and (${topic}::text is null or topic_id = ${topic})
    order by created_at, id`;

  const lessonIds = [...new Set([...progress.map((p) => p.lesson_id), ...events.map((e) => e.lesson_id)])];
  for (const id of lessonIds) {
    const p = progress.find((r) => r.lesson_id === id);
    const evs = events.filter((e) => e.lesson_id === id);
    console.log(`\n# ${id}`);
    if (p) {
      console.log(
        `status: ${p.completed_at ? `completed ${p.completed_at.toISOString().slice(0, 16)} score ${p.score}` : `in progress, step ${p.current_step}`}` +
          `  (started ${p.started_at.toISOString().slice(0, 16)})`,
      );
    }

    // Time per step from consecutive step events.
    const steps = evs.filter((e) => e.kind === "step");
    if (steps.length) {
      const startAt = p?.started_at ?? steps[0].created_at;
      let prev = { step: 0, at: startAt };
      const dwell = [];
      for (const s of steps) {
        dwell.push(`step ${prev.step + 1}: ${fmtMs(s.created_at - prev.at)}`);
        prev = { step: s.step, at: s.created_at };
      }
      console.log(`time: ${dwell.join(", ")}`);
    }

    const byEx = new Map();
    for (const e of evs) {
      if (!e.exercise_id) continue;
      if (!byEx.has(e.exercise_id)) byEx.set(e.exercise_id, []);
      byEx.get(e.exercise_id).push(e);
    }
    for (const [ex, list] of byEx) {
      const answers = list.filter((e) => e.kind === "answer");
      const first = answers[0];
      const solved = answers.some((e) => e.correct);
      const revealed = list.some((e) => e.kind === "reveal");
      const tag = revealed ? "REVEALED" : !solved ? "UNSOLVED" : first?.correct ? "first try" : `solved on try ${answers.findIndex((e) => e.correct) + 1}`;
      console.log(`\n  ## ${ex} (step ${list[0].step ?? "?"}): ${tag}`);
      for (const a of answers.filter((e) => !e.correct)) {
        const pl = a.payload ?? {};
        const shown = pl.answers ? JSON.stringify(pl.answers) : pl.option ? JSON.stringify(pl.option) : "";
        console.log(`    ✗ try ${pl.attempt ?? "?"} after ${fmtMs(pl.ms)}: ${shown}${pl.wrong?.length ? `  wrong: ${pl.wrong.join(", ")}` : ""}`);
      }
      const ok = answers.find((e) => e.correct);
      if (ok) console.log(`    ✓ after ${fmtMs(ok.payload?.ms)}`);
    }

    const help = evs.filter((e) => e.kind === "help");
    if (help.length) {
      console.log("\n  ## help questions");
      for (const h of help) console.log(`    - step ${h.step + 1}: ${h.payload?.question}`);
    }
  }

  if (lessonIds.length === 0) console.log("\n(no lesson activity yet)");
} finally {
  await sql.end();
}
