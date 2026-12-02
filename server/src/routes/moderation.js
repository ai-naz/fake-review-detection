import { Router } from 'express';
import { query, tx } from '../db.js';
import { config } from '../config.js';
import { requireAuth, requireModerator } from '../middleware/auth.js';

const r = Router();
r.use(requireAuth, requireModerator);

const CARD = `
  SELECT m.id, m.title, m.description, m.type, m.language, m.semester, m.status, m.mime_type, m.file_name,
         m.file_size, m.created_at, COALESCE(c.code, c.title) AS course_code, t.name AS topic_name, u.name AS author_name, u.email AS author_email
  FROM materials m JOIN courses c ON c.id = m.course_id JOIN topics t ON t.id = m.topic_id
  JOIN users u ON u.id = m.author_id`;

r.get('/stats', async (_req, res) => {
  const { rows: [s] } = await query(`
    SELECT (SELECT count(*) FROM materials WHERE status = 'pending')::int AS pending,
           (SELECT count(DISTINCT material_id) FROM flags WHERE NOT resolved)::int AS flagged,
           (SELECT count(*) FROM materials WHERE status = 'hidden')::int AS hidden,
           (SELECT count(*) FROM materials WHERE status = 'published')::int AS published`);
  res.json(s);
});

// New uploads waiting for review
r.get('/queue', async (_req, res) => {
  const { rows } = await query(`${CARD} WHERE m.status = 'pending' ORDER BY m.created_at ASC`);
  res.json(rows);
});

// Materials with unresolved complaints
r.get('/flags', async (_req, res) => {
  const { rows } = await query(`
    SELECT x.*, f.flags FROM (${CARD}) x
    JOIN (SELECT material_id,
            json_agg(json_build_object('reason', fl.reason, 'note', fl.note, 'user', u.name, 'created_at', fl.created_at)
                     ORDER BY fl.created_at) AS flags,
            count(*) AS n
          FROM flags fl JOIN users u ON u.id = fl.user_id
          WHERE NOT fl.resolved GROUP BY material_id) f ON f.material_id = x.id
    ORDER BY f.n DESC, x.created_at`);
  res.json(rows);
});

// Publish + reward the author (only the first time a material is published)
r.post('/:id/approve', async (req, res) => {
  const id = Number(req.params.id);
  const out = await tx(async (c) => {
    const { rows: [m] } = await c.query(
      `UPDATE materials SET status = 'published', published_at = COALESCE(published_at, now()), reject_reason = NULL
       WHERE id = $1 AND status IN ('pending', 'rejected') RETURNING id, author_id, title`, [id]);
    if (!m) return null;
    const { rows: [rewarded] } = await c.query(
      `SELECT 1 FROM credit_log WHERE material_id = $1 AND reason = 'Материал опубликован'`, [id]);
    if (!rewarded) {
      await c.query('UPDATE users SET credits = credits + $1 WHERE id = $2', [config.credits.uploadReward, m.author_id]);
      await c.query(`INSERT INTO credit_log (user_id, delta, reason, material_id) VALUES ($1, $2, 'Материал опубликован', $3)`,
        [m.author_id, config.credits.uploadReward, id]);
    }
    return m;
  });
  if (!out) return res.status(404).json({ error: 'Материал не в очереди' });
  res.json({ ok: true });
});

r.post('/:id/reject', async (req, res) => {
  const reason = String(req.body?.reason || '').trim() || 'Не соответствует правилам';
  const { rowCount } = await query(
    `UPDATE materials SET status = 'rejected', reject_reason = $2 WHERE id = $1 AND status = 'pending'`,
    [Number(req.params.id), reason]);
  res.status(rowCount ? 200 : 404).json({ ok: !!rowCount });
});

// Complaint handling: hide keeps the file, restore dismisses the complaints.
// Hiding takes back the upload reward; restoring gives it back.
const REWARD = 'Материал опубликован';
const REVOKED = 'Материал скрыт модератором';
const RETURNED = 'Материал восстановлен';

async function rewardBalance(c, id) {
  const { rows: [r] } = await c.query(
    `SELECT COALESCE(sum(delta) FILTER (WHERE reason IN ($2, $3, $4)), 0)::int AS kept
     FROM credit_log WHERE material_id = $1`, [id, REWARD, REVOKED, RETURNED]);
  return r.kept; // reward the author currently keeps for this material
}

r.post('/:id/hide', async (req, res) => {
  const id = Number(req.params.id);
  await tx(async (c) => {
    const { rows: [m] } = await c.query(`UPDATE materials SET status = 'hidden' WHERE id = $1 RETURNING author_id`, [id]);
    if (!m) return;
    await c.query('UPDATE flags SET resolved = true WHERE material_id = $1', [id]);
    const kept = await rewardBalance(c, id);
    if (kept > 0) {
      // credits can't go below zero: take back what the author still has
      await c.query('UPDATE users SET credits = credits - LEAST(credits, $1) WHERE id = $2', [kept, m.author_id]);
      await c.query(`INSERT INTO credit_log (user_id, delta, reason, material_id) VALUES ($1, $2, $3, $4)`,
        [m.author_id, -kept, REVOKED, id]);
    }
  });
  res.json({ ok: true });
});

r.post('/:id/restore', async (req, res) => {
  const id = Number(req.params.id);
  await tx(async (c) => {
    const { rows: [m] } = await c.query(
      `UPDATE materials SET status = 'published', published_at = COALESCE(published_at, now()) WHERE id = $1 RETURNING author_id`, [id]);
    if (!m) return;
    await c.query('UPDATE flags SET resolved = true WHERE material_id = $1', [id]);
    const { rows: [given] } = await c.query(`SELECT 1 FROM credit_log WHERE material_id = $1 AND reason = $2`, [id, REWARD]);
    const kept = await rewardBalance(c, id);
    if (given && kept < config.credits.uploadReward) {
      const back = config.credits.uploadReward - kept;
      await c.query('UPDATE users SET credits = credits + $1 WHERE id = $2', [back, m.author_id]);
      await c.query(`INSERT INTO credit_log (user_id, delta, reason, material_id) VALUES ($1, $2, $3, $4)`,
        [m.author_id, back, RETURNED, id]);
    }
  });
  res.json({ ok: true });
});

r.delete('/:id', async (req, res) => {
  const { rows: [m] } = await query('DELETE FROM materials WHERE id = $1 RETURNING id', [Number(req.params.id)]);
  res.status(m ? 204 : 404).end();
});

export default r;
