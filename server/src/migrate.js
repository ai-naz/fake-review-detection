// Idempotent schema updates, run on every server start (safe for an already seeded database).
import { query } from './db.js';

export async function migrate() {
  const { rows: [r] } = await query(`SELECT to_regclass('public.courses') AS t`);
  if (!r.t) return; // empty database: seed.js creates the full schema
  await query(`
    -- Students can add their own courses: a course may have only a name, no code
    ALTER TABLE courses ALTER COLUMN code DROP NOT NULL;
    -- No duplicates that differ only in letter case ("databases" = "Databases")
    CREATE UNIQUE INDEX IF NOT EXISTS courses_title_ci  ON courses (lower(title));
    CREATE UNIQUE INDEX IF NOT EXISTS topics_name_ci    ON topics (course_id, lower(name));
    CREATE UNIQUE INDEX IF NOT EXISTS teachers_name_ci  ON teachers (lower(name));
    -- Email confirmation: existing accounts count as confirmed
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS email_codes (
      user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code_hash  TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts   INTEGER NOT NULL DEFAULT 0,
      sent_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}
