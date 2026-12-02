import { Router } from 'express';
import multer from 'multer';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { sniffFormat, sha256, buildPreview, findPreview, readFile, saveOriginal } from '../files.js';
import { cleanName, courseId, topicId, teacherId } from '../taxonomy.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxFileMb * 1024 * 1024 } });

const TYPES = ['notes', 'cheatsheet', 'practice_test'];
const LANGS = ['ru', 'kk', 'en'];

// Shared SELECT for material cards / details
const BASE_SELECT = `
  SELECT m.id, m.title, m.description, m.type, m.language, m.semester, m.status, m.mime_type,
         m.file_size, m.created_at, m.published_at, m.author_id, m.reject_reason,
         c.id AS course_id, c.code AS course_code, c.title AS course_title,
         t.id AS topic_id, t.name AS topic_name,
         te.id AS teacher_id, te.name AS teacher_name,
         u.name AS author_name,
         (SELECT count(*) FROM votes v WHERE v.material_id = m.id AND v.helpful)::int     AS helpful,
         (SELECT count(*) FROM votes v WHERE v.material_id = m.id AND NOT v.helpful)::int AS not_helpful,
         (SELECT count(*) FROM downloads d WHERE d.material_id = m.id)::int               AS downloads,
         (SELECT count(*) FROM comments cm WHERE cm.material_id = m.id)::int              AS comments
  FROM materials m
  JOIN courses c ON c.id = m.course_id
  JOIN topics t ON t.id = m.topic_id
  LEFT JOIN teachers te ON te.id = m.teacher_id
  JOIN users u ON u.id = m.author_id`;

const canSee = (m, user) =>
  m.status === 'published' || m.author_id === user.id || user.role === 'moderator';

async function getMaterial(id) {
  const { rows } = await query(`${BASE_SELECT} WHERE m.id = $1`, [id]);
  return rows[0];
}

// ---------- Search & filters ----------
r.get('/', requireAuth, async (req, res) => {
  const { q, courseId, topicId, teacherId, type, language, semester, myCourses, sort = 'new' } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = 24;
  const where = [`m.status = 'published'`];
  const params = [];
  const add = (sql, val) => { params.push(val); where.push(sql.replace('?', `$${params.length}`)); };

  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    const i = `$${params.length}`;
    where.push(`(m.title ILIKE ${i} OR m.description ILIKE ${i} OR c.code ILIKE ${i} OR c.title ILIKE ${i} OR t.name ILIKE ${i})`);
  }
  if (courseId) add('m.course_id = ?', Number(courseId));
  if (topicId) add('m.topic_id = ?', Number(topicId));
  if (teacherId) add('m.teacher_id = ?', Number(teacherId));
  if (TYPES.includes(type)) add('m.type = ?', type);
  if (LANGS.includes(language)) add('m.language = ?', language);
  if (semester) add('m.semester = ?', semester);
  if (myCourses === '1') add('m.course_id IN (SELECT course_id FROM user_courses WHERE user_id = ?)', req.user.id);

  const order = {
    new: 'm.published_at DESC',
    top: '(helpful - not_helpful) DESC, m.published_at DESC',
    popular: 'downloads DESC, m.published_at DESC',
  }[sort] || 'm.published_at DESC';

  const sql = `SELECT * FROM (${BASE_SELECT} WHERE ${where.join(' AND ')}) x
               ORDER BY ${order.replaceAll('m.', 'x.')} LIMIT ${limit + 1} OFFSET ${(page - 1) * limit}`;
  const { rows } = await query(sql, params);
  res.json({ items: rows.slice(0, limit), page, hasMore: rows.length > limit });
});

// ---------- Upload: auto-checks, then published right away ----------
// No pre-moderation: a material goes to moderators only after a complaint (see /:id/flag).
r.post('/', requireAuth, upload.single('file'), async (req, res) => {
  const b = req.body || {};
  if (!req.file) return res.status(400).json({ error: 'Прикрепите файл' });
  if (b.honestUpload !== 'true') {
    return res.status(400).json({ error: 'Подтвердите, что это честная загрузка' });
  }
  if (!b.title?.trim()) return res.status(400).json({ error: 'Укажите название' });
  if (b.title.trim().length > 200) return res.status(400).json({ error: 'Название: максимум 200 символов' });
  if (!TYPES.includes(b.type)) return res.status(400).json({ error: 'Выберите тип материала' });
  if (!LANGS.includes(b.language)) return res.status(400).json({ error: 'Выберите язык' });
  if (!b.semester) return res.status(400).json({ error: 'Выберите семестр' });
  if (!cleanName(b.course)) return res.status(400).json({ error: 'Укажите курс' });
  if (!cleanName(b.topic)) return res.status(400).json({ error: 'Укажите тему' });

  // Auto-check 1: real file format
  const fmt = sniffFormat(req.file.buffer);
  if (!fmt) return res.status(415).json({ error: 'Формат не поддерживается. Разрешены PDF, PNG, JPG, WEBP, DOCX' });

  // Auto-check 2: exact duplicate
  const hash = sha256(req.file.buffer);
  const { rows: [dup] } = await query('SELECT id, title FROM materials WHERE file_hash = $1', [hash]);
  if (dup) return res.status(409).json({ error: `Такой файл уже есть: «${dup.title}»`, duplicateId: dup.id });

  // Everything in one transaction: if the file turns out broken, no new course/topic is left behind
  let id;
  try {
    id = await tx(async (c) => {
      const course = await courseId(c, b.course, req.user.faculty);
      const topic = await topicId(c, course, b.topic);
      const teacher = await teacherId(c, b.teacher);
      const { rows: [m] } = await c.query(
        `INSERT INTO materials (author_id, title, description, course_id, topic_id, teacher_id, semester, type,
           language, file_path, file_name, mime_type, file_size, file_hash, honest_upload, status, published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,'published',now()) RETURNING id`,
        [req.user.id, b.title.trim(), (b.description || '').trim().slice(0, 1000), course, topic, teacher,
          b.semester, b.type, b.language, `${hash}.${fmt.ext}`,
          Buffer.from(req.file.originalname, 'latin1').toString('utf8'), fmt.mime, req.file.size, hash]);
      // Auto-check 3: PDF must be readable (catches broken / password-protected files)
      try {
        await buildPreview(m.id, req.file.buffer, fmt.kind, c);
      } catch {
        throw Object.assign(new Error('Файл повреждён или защищён паролем'), { status: 422 });
      }
      await saveOriginal(m.id, fmt.mime, req.file.buffer, c);
      // Reward right away (the moderator takes it back if the material is hidden after complaints)
      await c.query('UPDATE users SET credits = credits + $1 WHERE id = $2', [config.credits.uploadReward, req.user.id]);
      await c.query(`INSERT INTO credit_log (user_id, delta, reason, material_id) VALUES ($1, $2, 'Материал опубликован', $3)`,
        [req.user.id, config.credits.uploadReward, m.id]);
      return m.id;
    });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    if (e.code === '23505' && e.constraint?.includes('file_hash')) {
      return res.status(409).json({ error: 'Такой файл уже есть' });
    }
    throw e;
  }
  res.status(201).json(await getMaterial(id));
});

// ---------- Details ----------
r.get('/:id', requireAuth, async (req, res) => {
  const m = await getMaterial(Number(req.params.id));
  if (!m || !canSee(m, req.user)) return res.status(404).json({ error: 'Материал не найден' });
  const [{ rows: [vote] }, { rows: [dl] }, { rows: [flag] }, preview] = await Promise.all([
    query('SELECT helpful FROM votes WHERE user_id = $1 AND material_id = $2', [req.user.id, m.id]),
    query('SELECT 1 FROM downloads WHERE user_id = $1 AND material_id = $2', [req.user.id, m.id]),
    query('SELECT reason FROM flags WHERE user_id = $1 AND material_id = $2', [req.user.id, m.id]),
    findPreview(m.id),
  ]);
  const isAuthor = m.author_id === req.user.id;
  res.json({
    ...m,
    my_vote: vote ? vote.helpful : null,
    downloaded: !!dl,
    my_flag: flag?.reason || null,
    is_author: isAuthor,
    preview: preview?.ext || null,
    download_cost: isAuthor || dl || req.user.role === 'moderator' ? 0 : config.credits.downloadCost,
  });
});

// First page / thumbnail only
r.get('/:id/preview', requireAuth, async (req, res) => {
  const m = await getMaterial(Number(req.params.id));
  if (!m || !canSee(m, req.user)) return res.status(404).end();
  const f = await readFile(m.id, 'preview');
  if (!f) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.type(f.mime).send(f.data);
});

// ---------- Download (spends credits once) ----------
r.post('/:id/download', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const m = await getMaterial(id);
  if (!m || !canSee(m, req.user)) return res.status(404).json({ error: 'Материал не найден' });

  const result = await tx(async (c) => {
    const { rows: [already] } = await c.query(
      'SELECT 1 FROM downloads WHERE user_id = $1 AND material_id = $2', [req.user.id, id]);
    const free = already || m.author_id === req.user.id || req.user.role === 'moderator';
    if (!free) {
      const cost = config.credits.downloadCost;
      const { rowCount } = await c.query(
        'UPDATE users SET credits = credits - $1 WHERE id = $2 AND credits >= $1', [cost, req.user.id]);
      if (!rowCount) return { error: `Недостаточно кредитов (нужно ${cost}). Загрузите свой материал, чтобы заработать.` };
      await c.query(`INSERT INTO credit_log (user_id, delta, reason, material_id) VALUES ($1, $2, 'Скачивание', $3)`,
        [req.user.id, -cost, id]);
      await c.query('INSERT INTO downloads (user_id, material_id) VALUES ($1, $2)', [req.user.id, id]);
    }
    return { ok: true };
  });
  if (result.error) return res.status(402).json(result);
  res.json({ url: `/api/materials/${id}/file` });
});

r.get('/:id/file', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const { rows: [m] } = await query('SELECT * FROM materials WHERE id = $1', [id]);
  if (!m || !canSee(m, req.user)) return res.status(404).end();
  const { rows: [dl] } = await query('SELECT 1 FROM downloads WHERE user_id = $1 AND material_id = $2', [req.user.id, id]);
  if (!dl && m.author_id !== req.user.id && req.user.role !== 'moderator') {
    return res.status(402).json({ error: 'Сначала получите доступ к материалу' });
  }
  const f = await readFile(id, 'original');
  if (!f) return res.status(404).json({ error: 'Файл не найден' });
  res.attachment(m.file_name);
  res.type(f.mime).send(f.data);
});

// ---------- Social layer ----------
r.post('/:id/vote', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const m = await getMaterial(id);
  if (!m || m.status !== 'published') return res.status(404).json({ error: 'Материал не найден' });
  if (m.author_id === req.user.id) return res.status(400).json({ error: 'Нельзя оценивать свой материал' });
  const { helpful } = req.body || {};
  if (helpful === null) {
    await query('DELETE FROM votes WHERE user_id = $1 AND material_id = $2', [req.user.id, id]);
  } else {
    await query(`INSERT INTO votes VALUES ($1, $2, $3)
                 ON CONFLICT (user_id, material_id) DO UPDATE SET helpful = EXCLUDED.helpful`,
      [req.user.id, id, !!helpful]);
  }
  const fresh = await getMaterial(id);
  res.json({ helpful: fresh.helpful, not_helpful: fresh.not_helpful, my_vote: helpful === null ? null : !!helpful });
});

r.get('/:id/comments', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT cm.id, cm.body, cm.created_at, cm.user_id, u.name AS author_name, u.role AS author_role
     FROM comments cm JOIN users u ON u.id = cm.user_id
     WHERE cm.material_id = $1 ORDER BY cm.created_at ASC`, [Number(req.params.id)]);
  res.json(rows);
});

r.post('/:id/comments', requireAuth, async (req, res) => {
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Комментарий пустой' });
  if (body.length > 2000) return res.status(400).json({ error: 'Максимум 2000 символов' });
  const m = await getMaterial(Number(req.params.id));
  if (!m || m.status !== 'published') return res.status(404).json({ error: 'Материал не найден' });
  const { rows: [c] } = await query(
    'INSERT INTO comments (user_id, material_id, body) VALUES ($1, $2, $3) RETURNING id, body, created_at, user_id',
    [req.user.id, m.id, body]);
  res.status(201).json({ ...c, author_name: req.user.name, author_role: req.user.role });
});

r.delete('/:id/comments/:commentId', requireAuth, async (req, res) => {
  const { rowCount } = await query(
    `DELETE FROM comments WHERE id = $1 AND material_id = $2 AND (user_id = $3 OR $4)`,
    [Number(req.params.commentId), Number(req.params.id), req.user.id, req.user.role === 'moderator']);
  res.status(rowCount ? 204 : 404).end();
});

r.post('/:id/flag', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const { reason, note = '' } = req.body || {};
  if (!['duplicate', 'rules', 'quality'].includes(reason)) return res.status(400).json({ error: 'Выберите причину' });
  const m = await getMaterial(id);
  if (!m || m.status !== 'published') return res.status(404).json({ error: 'Материал не найден' });
  if (m.author_id === req.user.id) return res.status(400).json({ error: 'Нельзя пожаловаться на свой материал' });
  try {
    await query('INSERT INTO flags (user_id, material_id, reason, note) VALUES ($1, $2, $3, $4)',
      [req.user.id, id, reason, String(note).slice(0, 500)]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Вы уже отправили жалобу' });
    throw e;
  }
  // Any complaint puts the material into the moderators' "Жалобы" list (it stays visible);
  // after N unresolved complaints it is hidden automatically until a moderator decides
  const { rows: [{ n }] } = await query(
    'SELECT count(*)::int AS n FROM flags WHERE material_id = $1 AND NOT resolved', [id]);
  if (n >= config.credits.flagsToAutoHide) {
    await query(`UPDATE materials SET status = 'hidden' WHERE id = $1`, [id]);
  }
  res.status(201).json({ ok: true, hidden: n >= config.credits.flagsToAutoHide });
});

// Author can delete own material (moderators too)
r.delete('/:id', requireAuth, async (req, res) => {
  const { rows: [m] } = await query('SELECT * FROM materials WHERE id = $1', [Number(req.params.id)]);
  if (!m) return res.status(404).end();
  if (m.author_id !== req.user.id && req.user.role !== 'moderator') return res.status(403).end();
  await query('DELETE FROM materials WHERE id = $1', [m.id]); // files are removed by ON DELETE CASCADE
  res.status(204).end();
});

export default r;
