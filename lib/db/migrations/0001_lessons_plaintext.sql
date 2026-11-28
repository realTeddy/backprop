-- 0001: authored lessons + plaintext tutor messages.
--
-- 1. Tutor messages move from ChaCha20 ciphertext to a plain `content` column
--    (JSON envelope {version: 1, parts}). The old columns become nullable here
--    and are dropped in 0002 once no deployed code writes them.
-- 2. Lesson progress and a per-event activity log for authored lessons.

ALTER TABLE tutor_messages ADD COLUMN IF NOT EXISTS content text;
ALTER TABLE tutor_messages ALTER COLUMN ciphertext_b64 DROP NOT NULL;
ALTER TABLE tutor_messages ALTER COLUMN nonce_b64 DROP NOT NULL;

-- One row per (user, lesson). current_step lets the learner resume mid-lesson.
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson_id    text NOT NULL,
  topic_id     text NOT NULL,
  current_step integer NOT NULL DEFAULT 0,
  score        integer,            -- 0-100, set when the lesson is completed
  started_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS lesson_progress_topic_idx ON lesson_progress(user_id, topic_id);

-- Append-only log: every answer, hint, solution reveal, step and help question.
-- kind: answer | hint | reveal | step | help | complete
CREATE TABLE IF NOT EXISTS lesson_events (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson_id   text NOT NULL,
  topic_id    text NOT NULL,
  step        integer,
  exercise_id text,
  kind        text NOT NULL,
  correct     boolean,
  payload     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_events_lesson_idx ON lesson_events(user_id, lesson_id, created_at);

ALTER TABLE lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE lesson_events   ENABLE ROW LEVEL SECURITY;

CREATE POLICY "lesson_progress self-all" ON lesson_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "lesson_events self-all" ON lesson_events
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
