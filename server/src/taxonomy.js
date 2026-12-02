// Find-or-create for courses, topics and teachers typed by students on upload.
// Matching ignores letter case and extra spaces, so "databases " and "Databases" are the same course.

const MAX = 100;
export const cleanName = (s) => String(s || '').trim().replace(/\s+/g, ' ');

function check(name, what) {
  if (!name) return `Укажите ${what}`;
  if (name.length > MAX) return `${what[0].toUpperCase()}${what.slice(1)}: максимум ${MAX} символов`;
  return null;
}

async function findOrInsert(db, findSql, findParams, insertSql, insertParams) {
  const found = await db.query(findSql, findParams);
  if (found.rows[0]) return found.rows[0].id;
  const ins = await db.query(insertSql, insertParams);
  if (ins.rows[0]) return ins.rows[0].id;
  // Someone created the same name at the same moment: read it back
  return (await db.query(findSql, findParams)).rows[0].id;
}

// "CSCI2104", "Databases" and "CSCI2104 · Databases" all find the same existing course
export async function courseId(db, raw, faculty) {
  const name = cleanName(raw);
  const err = check(name, 'курс');
  if (err) throw Object.assign(new Error(err), { status: 400 });
  return findOrInsert(db,
    `SELECT id FROM courses WHERE lower(title) = lower($1) OR lower(code) = lower($1)
       OR lower(code || ' · ' || title) = lower($1) ORDER BY code NULLS LAST LIMIT 1`, [name],
    `INSERT INTO courses (code, title, faculty) VALUES (NULL, $1, $2) ON CONFLICT DO NOTHING RETURNING id`,
    [name, faculty || 'Other']);
}

export async function topicId(db, course, raw) {
  const name = cleanName(raw);
  const err = check(name, 'тему');
  if (err) throw Object.assign(new Error(err), { status: 400 });
  return findOrInsert(db,
    'SELECT id FROM topics WHERE course_id = $1 AND lower(name) = lower($2)', [course, name],
    'INSERT INTO topics (course_id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id', [course, name]);
}

// Teacher is optional: empty → null
export async function teacherId(db, raw) {
  const name = cleanName(raw);
  if (!name) return null;
  const err = check(name, 'имя преподавателя');
  if (err) throw Object.assign(new Error(err), { status: 400 });
  return findOrInsert(db,
    'SELECT id FROM teachers WHERE lower(name) = lower($1)', [name],
    'INSERT INTO teachers (name) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id', [name]);
}
