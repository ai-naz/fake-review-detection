import { Router } from 'express';
import { query } from '../db.js';

const r = Router();

// Courses, topics and teachers (students can add new ones when uploading)
r.get('/', async (_req, res) => {
  const { rows: courses } = await query(
    `SELECT c.id, c.code, c.title, c.faculty,
       COALESCE(json_agg(json_build_object('id', t.id, 'name', t.name) ORDER BY t.id)
         FILTER (WHERE t.id IS NOT NULL), '[]') AS topics
     FROM courses c LEFT JOIN topics t ON t.course_id = c.id
     GROUP BY c.id ORDER BY c.code NULLS LAST, c.title`);
  const { rows: teachers } = await query('SELECT id, name FROM teachers ORDER BY name');
  res.json({
    courses,
    teachers,
    types: [
      { id: 'notes', label: 'Конспект' },
      { id: 'cheatsheet', label: 'Шпаргалка' },
      { id: 'practice_test', label: 'Тренировочный тест' },
    ],
    languages: [
      { id: 'ru', label: 'Русский' },
      { id: 'kk', label: 'Қазақша' },
      { id: 'en', label: 'English' },
    ],
    semesters: ['Fall 2024', 'Spring 2025', 'Fall 2025', 'Spring 2026', 'Fall 2026'],
    faculties: [...new Set(courses.map((c) => c.faculty))],
  });
});

// Public contributor leaderboard (social recognition)
r.get('/contributors', async (_req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.name, u.faculty,
       count(DISTINCT m.id)::int AS materials,
       count(DISTINCT d.user_id || '-' || d.material_id)::int AS downloads
     FROM users u
     JOIN materials m ON m.author_id = u.id AND m.status = 'published'
     LEFT JOIN downloads d ON d.material_id = m.id
     GROUP BY u.id ORDER BY downloads DESC, materials DESC LIMIT 10`);
  res.json(rows);
});

export default r;
