-- PeerNotes schema (PostgreSQL)

DROP TABLE IF EXISTS email_codes, files, credit_log, flags, comments, votes, downloads, materials,
  user_courses, topics, teachers, courses, users CASCADE;
DROP TYPE IF EXISTS material_type, material_lang, material_status, user_role, flag_reason;

CREATE TYPE user_role       AS ENUM ('student', 'moderator');
CREATE TYPE material_type   AS ENUM ('notes', 'cheatsheet', 'practice_test');
CREATE TYPE material_lang   AS ENUM ('ru', 'kk', 'en');
CREATE TYPE material_status AS ENUM ('pending', 'published', 'rejected', 'hidden');
CREATE TYPE flag_reason     AS ENUM ('duplicate', 'rules', 'quality');

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  faculty       TEXT NOT NULL DEFAULT '',
  role          user_role NOT NULL DEFAULT 'student',
  credits       INTEGER NOT NULL DEFAULT 20 CHECK (credits >= 0),
  email_verified BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE courses (
  id      SERIAL PRIMARY KEY,
  code    TEXT UNIQUE,              -- NULL for courses added by students
  title   TEXT NOT NULL,
  faculty TEXT NOT NULL
);

CREATE TABLE topics (
  id        SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  UNIQUE (course_id, name)
);

CREATE TABLE teachers (
  id   SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL
);

CREATE UNIQUE INDEX courses_title_ci ON courses (lower(title));
CREATE UNIQUE INDEX topics_name_ci   ON topics (course_id, lower(name));
CREATE UNIQUE INDEX teachers_name_ci ON teachers (lower(name));

CREATE TABLE user_courses (
  user_id   INTEGER REFERENCES users(id) ON DELETE CASCADE,
  course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, course_id)
);

CREATE TABLE materials (
  id            SERIAL PRIMARY KEY,
  author_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  course_id     INTEGER NOT NULL REFERENCES courses(id),
  topic_id      INTEGER NOT NULL REFERENCES topics(id),
  teacher_id    INTEGER REFERENCES teachers(id),
  semester      TEXT NOT NULL,
  type          material_type NOT NULL,
  language      material_lang NOT NULL,
  file_path     TEXT NOT NULL,
  file_name     TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  file_size     INTEGER NOT NULL,
  file_hash     TEXT UNIQUE NOT NULL,          -- duplicate detection
  status        material_status NOT NULL DEFAULT 'pending',
  honest_upload BOOLEAN NOT NULL CHECK (honest_upload),
  reject_reason TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at  TIMESTAMPTZ
);
CREATE INDEX materials_search_idx ON materials
  USING GIN (to_tsvector('simple', title || ' ' || description));

CREATE TABLE downloads (
  user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
  material_id INTEGER REFERENCES materials(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, material_id)
);

CREATE TABLE votes (
  user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
  material_id INTEGER REFERENCES materials(id) ON DELETE CASCADE,
  helpful     BOOLEAN NOT NULL,
  PRIMARY KEY (user_id, material_id)
);

CREATE TABLE comments (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE flags (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  reason      flag_reason NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  resolved    BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, material_id)
);

CREATE TABLE credit_log (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta       INTEGER NOT NULL,
  reason      TEXT NOT NULL,
  material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Uploaded files and first-page previews live in the database,
-- so they survive redeploys on hosts without a persistent disk.
CREATE TABLE files (
  material_id INTEGER NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('original', 'preview')),
  mime        TEXT NOT NULL,
  data        BYTEA NOT NULL,
  PRIMARY KEY (material_id, kind)
);

-- One-time sign-up codes (only a hash is stored)
CREATE TABLE email_codes (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
