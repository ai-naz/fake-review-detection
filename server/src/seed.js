// Creates the schema and demo data.
//   npm run db:init      → wipes the database and seeds it again
//   on server start      → seeds automatically only if the database is empty (see index.js)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { pool, query } from './db.js';
import { sha256, buildPreview, saveOriginal } from './files.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const DEMO_PASSWORD = 'password123';

const COURSES = [
  ['CSCI2104', 'Databases', 'IT', ['ER modelling', 'SQL basics', 'Normalization', 'Transactions', 'Indexes']],
  ['CSCI2106', 'Algorithms and Data Structures', 'IT', ['Sorting', 'Graphs', 'Dynamic programming', 'Trees', 'Hashing']],
  ['CSCI3202', 'Web Development', 'IT', ['HTML/CSS', 'JavaScript', 'React', 'REST API', 'Node.js']],
  ['CSCI3310', 'Machine Learning', 'IT', ['Linear regression', 'Classification', 'Clustering', 'Neural networks', 'Evaluation']],
  ['CSCI3104', 'Operating Systems', 'IT', ['Processes', 'Memory', 'Scheduling', 'File systems', 'Concurrency']],
  ['MATH1102', 'Calculus II', 'Math', ['Integrals', 'Series', 'Multivariable', 'Differential equations']],
  ['MATH2201', 'Probability and Statistics', 'Math', ['Probability', 'Distributions', 'Hypothesis testing', 'Regression']],
  ['BUS2101', 'Principles of Marketing', 'Business', ['Consumer behavior', 'Segmentation', '4P', 'Digital marketing']],
];
const TEACHERS = ['Aigerim Nurlanovna', 'Daniyar Seitkali', 'Elena Petrova', 'Marat Abenov', 'Saule Tokhtarova', 'John Smith'];

// Demo data dates follow the Jira timeline: Sprint 0 (21.09–04.10.2026) is when
// the core was built and tested locally, so test accounts and test uploads are dated inside it.
const at = (day, time = '12:00') => `${day}T${time}:00+05:00`;

async function makePdf(title, lines, accent) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let p = 0; p < 3; p++) {
    const page = doc.addPage([595, 842]);
    page.drawRectangle({ x: 0, y: 802, width: 595, height: 40, color: rgb(...accent) });
    page.drawText(p === 0 ? title : `${title} (page ${p + 1})`, { x: 40, y: 760, size: 22, font: bold, color: rgb(0.1, 0.1, 0.1) });
    lines.forEach((l, i) => page.drawText(l, { x: 40, y: 715 - i * 26, size: 13, font, color: rgb(0.25, 0.25, 0.25) }));
    for (let i = 0; i < 12; i++) {
      page.drawRectangle({ x: 40, y: 420 - i * 22, width: 300 + ((i * 53) % 200), height: 7, color: rgb(0.88, 0.86, 0.82) });
    }
  }
  return Buffer.from(await doc.save());
}

export async function seed() {
  await query(await fs.readFile(path.join(here, 'schema.sql'), 'utf8'));

  const courseIds = {};
  const topicIds = {};
  for (const [code, title, faculty, topics] of COURSES) {
    const { rows: [c] } = await query('INSERT INTO courses (code, title, faculty) VALUES ($1,$2,$3) RETURNING id', [code, title, faculty]);
    courseIds[code] = c.id;
    for (const t of topics) {
      const { rows: [tp] } = await query('INSERT INTO topics (course_id, name) VALUES ($1,$2) RETURNING id', [c.id, t]);
      topicIds[`${code}:${t}`] = tp.id;
    }
  }
  for (const t of TEACHERS) await query('INSERT INTO teachers (name) VALUES ($1)', [t]);

  const pw = await bcrypt.hash(DEMO_PASSWORD, 10);
  const mkUser = async (email, name, faculty, role, credits, created) =>
    (await query(`INSERT INTO users (email, password_hash, name, faculty, role, credits, created_at)
                  VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz, now())) RETURNING id`,
    [email, pw, name, faculty, role, credits, created])).rows[0].id;
  const mod = await mkUser('moderator@kbtu.kz', 'Модератор QA/CM', 'IT', 'moderator', 0, at('2026-09-22', '10:00'));
  const karina = await mkUser('karina@kbtu.kz', 'Karina', 'IT', 'student', 30, at('2026-09-22', '10:30'));
  const aruzhan = await mkUser('aruzhan@kbtu.kz', 'Aruzhan', 'IT', 'student', 44, at('2026-09-23', '15:00'));
  const timur = await mkUser('timur@kbtu.kz', 'Timur', 'Math', 'student', 18, at('2026-09-24', '11:00'));
  // Account for the teacher to test the site; created when the database is seeded
  const teacher = await mkUser('teacher@kbtu.kz', 'Teacher Demo', 'IT', 'student', 30, null);
  for (const code of ['CSCI2104', 'CSCI3202', 'CSCI3310']) {
    await query('INSERT INTO user_courses VALUES ($1,$2),($3,$2)', [karina, courseIds[code], teacher]);
  }

  // [author, title, description, course, topic, type, lang, status, accent, created, published]
  const samples = [
    [aruzhan, 'SQL joins cheat sheet', 'All join types with diagrams + common interview queries.', 'CSCI2104', 'SQL basics', 'cheatsheet', 'en', 'published', [0.85, 0.47, 0.34], '2026-09-25', '2026-09-26'],
    [aruzhan, 'Normalization 1NF–BCNF, week 6', 'Lecture notes with worked examples from class.', 'CSCI2104', 'Normalization', 'notes', 'ru', 'published', [0.36, 0.55, 0.45], '2026-09-26', '2026-09-27'],
    [timur, 'Midterm practice: integrals', '20 problems with answers, similar level to the midterm.', 'MATH1102', 'Integrals', 'practice_test', 'ru', 'published', [0.35, 0.47, 0.7], '2026-09-28', '2026-09-29'],
    [aruzhan, 'React hooks in one page', 'useState, useEffect, useMemo, custom hooks.', 'CSCI3202', 'React', 'cheatsheet', 'en', 'published', [0.85, 0.47, 0.34], '2026-09-29', '2026-09-30'],
    [timur, 'Dynamic programming patterns', 'Knapsack, LIS, edit distance — templates.', 'CSCI2106', 'Dynamic programming', 'notes', 'en', 'published', [0.55, 0.42, 0.65], '2026-09-30', '2026-10-01'],
    [timur, 'Hypothesis testing quiz', 'Self-check quiz, 15 questions.', 'MATH2201', 'Hypothesis testing', 'practice_test', 'kk', 'published', [0.35, 0.47, 0.7], '2026-10-01', '2026-10-02'],
    [aruzhan, 'Classification metrics', 'Precision, recall, F1, ROC — when to use which.', 'CSCI3310', 'Evaluation', 'cheatsheet', 'en', 'published', [0.36, 0.55, 0.45], '2026-10-02', '2026-10-02'],
    [timur, 'Scheduling algorithms notes', 'FCFS, SJF, RR with Gantt charts.', 'CSCI3104', 'Scheduling', 'notes', 'ru', 'published', [0.55, 0.42, 0.65], '2026-10-03', '2026-10-03'],
  ];

  const ids = [];
  for (const [author, title, desc, code, topic, type, lang, status, accent, created, published] of samples) {
    const buf = await makePdf(title, [desc, `Course: ${code}`, `Topic: ${topic}`], accent);
    const hash = sha256(buf);
    const { rows: [m] } = await query(
      `INSERT INTO materials (author_id, title, description, course_id, topic_id, teacher_id, semester, type, language,
         file_path, file_name, mime_type, file_size, file_hash, status, honest_upload, created_at, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,'Fall 2026',$7,$8,$9,$10,'application/pdf',$11,$12,$13::material_status,true,$14,$15)
       RETURNING id`,
      [author, title, desc, courseIds[code], topicIds[`${code}:${topic}`], 1 + (ids.length % TEACHERS.length),
        type, lang, `${hash}.pdf`, `${title}.pdf`, buf.length, hash, status,
        at(created, '14:00'), published ? at(published, '10:00') : null]);
    await saveOriginal(m.id, 'application/pdf', buf);
    await buildPreview(m.id, buf, 'pdf');
    ids.push(m.id);
  }

  // Some social activity, dated during Sprint 0 testing
  await query(`INSERT INTO downloads (user_id, material_id, created_at) VALUES
    ($1,$2,$6),($1,$3,$7),($4,$2,$8),($4,$5,$9)`,
  [karina, ids[0], ids[2], timur, ids[3], at('2026-09-27'), at('2026-09-30'), at('2026-09-28'), at('2026-10-01')]);
  await query('INSERT INTO votes VALUES ($1,$2,true),($3,$2,true),($1,$4,true),($3,$5,false)', [karina, ids[0], timur, ids[2], ids[3]]);
  await query(`INSERT INTO comments (user_id, material_id, body, created_at) VALUES
    ($1,$2,'Очень помогло перед квизом, спасибо!',$4), ($3,$2,'Добавь, пожалуйста, пример с FULL OUTER JOIN',$5)`,
  [karina, ids[0], timur, at('2026-09-27', '18:20'), at('2026-09-28', '09:45')]);
  await query(`INSERT INTO flags (user_id, material_id, reason, note, created_at)
    VALUES ($1,$2,'quality','Часть страниц нечитаема',$3)`, [karina, ids[5], at('2026-10-03', '16:10')]);
  await query(`INSERT INTO credit_log (user_id, delta, reason, created_at) VALUES
    ($1, 20, 'Бонус за регистрацию', $5), ($2, 20, 'Бонус за регистрацию', $6),
    ($3, 20, 'Бонус за регистрацию', $7), ($4, 20, 'Бонус за регистрацию', now())`,
  [karina, aruzhan, timur, teacher, at('2026-09-22', '10:30'), at('2026-09-23', '15:00'), at('2026-09-24', '11:00')]);

  void mod;
  console.log(`Seeded. Logins (password: ${DEMO_PASSWORD}):
  teacher   → teacher@kbtu.kz
  student   → karina@kbtu.kz
  moderator → moderator@kbtu.kz`);
}

// Seeds only when the database has no PeerNotes tables yet (first start on a new host)
export async function seedIfEmpty() {
  const { rows: [r] } = await query(`SELECT to_regclass('public.files') AS t`);
  if (r.t) return false;
  console.log('Empty database → creating tables and demo data…');
  await seed();
  return true;
}

// `node src/seed.js` (npm run db:init): always wipes and reseeds
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seed().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
}
