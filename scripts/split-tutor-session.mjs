#!/usr/bin/env node
/**
 * Split one tutor session into per-topic sessions.
 *
 * Before topic threads could be closed, the tutor sometimes taught several
 * topics in a single thread. This moves each topic's messages into its own
 * `tutor_sessions` row so every topic page shows only its own thread.
 *
 * Messages stay encrypted. Only `tutor_messages.session_id` is changed, so
 * no encryption key is needed, just DATABASE_URL (Postgres role, bypasses RLS).
 *
 * Usage:
 *   node --env-file=.env.local scripts/split-tutor-session.mjs <plan.json>          # dry run
 *   node --env-file=.env.local scripts/split-tutor-session.mjs <plan.json> --apply  # write
 *
 * Plan format:
 * {
 *   "session_id": "<uuid of the session to split>",
 *   "segments": [
 *     { "topic_id": "vectors-basics", "close": true },                       // first segment: keeps the original session id
 *     { "topic_id": "matrices-basics", "close": true,
 *       "start": { "at": "2026-05-17T14:42:33", "role": "user" } },        // first message (UTC, to the second) of this segment
 *     ...
 *   ]
 * }
 * `close: true` sets ended_at to the segment's last message (topic finished);
 * leave it false for topics still in progress so their thread stays open.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";

const [planPath, ...flags] = process.argv.slice(2);
const apply = flags.includes("--apply");
if (!planPath) {
  console.error("usage: split-tutor-session.mjs <plan.json> [--apply]");
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set (try: node --env-file=.env.local ...)");
  process.exit(2);
}

const plan = JSON.parse(readFileSync(planPath, "utf8"));
if (!plan.session_id || !Array.isArray(plan.segments) || plan.segments.length < 2) {
  console.error("plan needs session_id and at least two segments");
  process.exit(2);
}
if (plan.segments[0].start) {
  console.error("the first segment must not have a start (it begins at the first message)");
  process.exit(2);
}

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });

try {
  const [session] = await sql`
    select id, user_id, topic_id, started_at, ended_at
    from tutor_sessions where id = ${plan.session_id}`;
  if (!session) throw new Error(`session ${plan.session_id} not found`);

  const messages = await sql`
    select id, role,
           created_at,
           to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS') as ts
    from tutor_messages
    where session_id = ${plan.session_id}
    order by created_at, id`;
  if (messages.length === 0) throw new Error("session has no messages");

  // Resolve each segment's start index; every boundary must match exactly one message.
  const starts = plan.segments.map((seg, i) => {
    if (i === 0) return 0;
    const hits = messages
      .map((m, idx) => ({ m, idx }))
      .filter(({ m }) => m.ts === seg.start.at && m.role === seg.start.role);
    if (hits.length !== 1) {
      throw new Error(
        `segment ${i} (${seg.topic_id}): start ${seg.start.role}@${seg.start.at} matched ${hits.length} messages (already split?)`,
      );
    }
    return hits[0].idx;
  });
  for (let i = 1; i < starts.length; i++) {
    if (starts[i] <= starts[i - 1]) throw new Error(`segment ${i} starts before segment ${i - 1}`);
  }

  const segments = plan.segments.map((seg, i) => {
    const rows = messages.slice(starts[i], starts[i + 1] ?? messages.length);
    return {
      ...seg,
      rows,
      first: rows[0].created_at,
      last: rows[rows.length - 1].created_at,
    };
  });

  console.log(`Session ${session.id} (topic ${session.topic_id}, ${messages.length} messages)\n`);
  for (const [i, s] of segments.entries()) {
    console.log(
      `${String(i).padStart(2)}  ${s.topic_id.padEnd(22)} ${String(s.rows.length).padStart(3)} msgs  ` +
        `${s.first.toISOString().slice(0, 16)} → ${s.last.toISOString().slice(0, 16)}  ` +
        `${s.close ? "closed" : "open"}${i === 0 ? "  (keeps original id)" : ""}`,
    );
  }

  if (!apply) {
    console.log("\nDry run. Re-run with --apply to write.");
  } else {
    await sql.begin(async (tx) => {
      const [first, ...rest] = segments;
      await tx`
        update tutor_sessions
        set topic_id = ${first.topic_id},
            ended_at = ${first.close ? first.last : null}
        where id = ${session.id}`;
      for (const s of rest) {
        const [created] = await tx`
          insert into tutor_sessions (user_id, topic_id, started_at, ended_at)
          values (${session.user_id}, ${s.topic_id}, ${s.first}, ${s.close ? s.last : null})
          returning id`;
        const ids = s.rows.map((r) => r.id);
        await tx`update tutor_messages set session_id = ${created.id} where id in ${tx(ids)}`;
        console.log(`  ${s.topic_id} → new session ${created.id}`);
      }
    });
    console.log("\nDone.");
  }
} catch (err) {
  console.error(`\nAborted: ${err.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
